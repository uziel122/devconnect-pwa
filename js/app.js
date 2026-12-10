// js/app.js - Lógica del Cliente con Estrategia Offline-First y Background Sync

// 1. Registro del Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js')
        .then(registro => console.log('¡Éxito! Service Worker registrado:', registro))
        .catch(error => console.warn('Error al registrar Service Worker:', error));
} else {
    console.error('Este navegador no soporta Service Workers.');
}

// 2. Renderizado del Feed de Publicaciones
function renderizarFeed(posts) {
    const contenedorFeed = document.getElementById('feed');
    if (!contenedorFeed) return;

    contenedorFeed.innerHTML = '';

    if (!posts || posts.length === 0) {
        contenedorFeed.innerHTML = '<p class="text-center text-gray-500 py-8">No hay publicaciones aún. ¡Toca el botón azul para escribir!</p>';
        return;
    }

    posts.forEach(post => {
        const inicial = post.autor ? post.autor.charAt(0).toUpperCase() : '?';
        const tiempo = post.tiempo || 'Reciente';
        
        const badgePendiente = post.pendienteSync 
            ? '<span class="ml-2 text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-semibold"><i class="fa-solid fa-clock mr-1"></i>Pendiente de red</span>' 
            : '';

        const tarjetaHTML = `
            <article class="bg-white p-4 rounded-lg shadow mb-4 animate-fade-in">
                <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center">
                        <div class="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold mr-3">
                            ${inicial}
                        </div>
                        <div>
                            <h2 class="font-bold text-gray-800 flex items-center">
                                ${post.autor || 'Anónimo'}
                                ${badgePendiente}
                            </h2>
                            <p class="text-xs text-gray-500">${tiempo}</p>
                        </div>
                    </div>
                </div>
                <p class="text-gray-700">${post.contenido}</p>
            </article>
        `;
        contenedorFeed.innerHTML += tarjetaHTML;
    });
}

// Lee los posts guardados localmente en IndexedDB y los pinta en pantalla
async function cargarDesdeIndexedDB() {
    try {
        const postsLocales = await obtenerPosts();
        postsLocales.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        
        // ACTUALIZAMOS LA CACHÉ EN MEMORIA
        postsCache = postsLocales;
        renderizarFeed(postsCache);
    } catch (error) {
        console.error('[IndexedDB] Error al leer posts locales:', error);
    }
}

// 3. Inicialización del DOM y Flujo Online / Offline
document.addEventListener('DOMContentLoaded', () => {
    const modalPost = document.getElementById('modal-post');
    const btnNuevoPost = document.getElementById('btn-nuevo-post');
    const btnCerrarModal = document.getElementById('btn-cerrar-modal');
    const btnSyncManual = document.getElementById('btn-sync');
    const formTest = document.getElementById('form-firestore-test');
    const inputAutor = document.getElementById('input-autor');
    const inputMensaje = document.getElementById('input-mensaje');
    const btnGuardar = document.getElementById('btn-guardar-firestore');

    // Apertura y Cierre del Modal
    if (btnNuevoPost && modalPost) {
        btnNuevoPost.addEventListener('click', () => {
            modalPost.classList.remove('hidden');
            inputAutor.focus();
        });
    }

    if (btnCerrarModal && modalPost) {
        btnCerrarModal.addEventListener('click', () => modalPost.classList.add('hidden'));
    }

    if (modalPost) {
        modalPost.addEventListener('click', (e) => {
            if (e.target === modalPost) modalPost.classList.add('hidden');
        });
    }

    // Botón superior para forzar manualmente Background Sync
    if (btnSyncManual) {
        btnSyncManual.addEventListener('click', async () => {
            if ('serviceWorker' in navigator && 'SyncManager' in window) {
                const swReg = await navigator.serviceWorker.ready;
                await swReg.sync.register('sync-firebase-posts');
                alert('Sincronización en segundo plano solicitada.');
            } else {
                cargarDesdeIndexedDB();
            }
        });
    }

    // PASO A: Renderizamos inmediatamente el contenido local
    cargarDesdeIndexedDB();

    // PASO B: Envío con estrategia Offline-First y Timeout de 3 segundos
    if (formTest) {
        formTest.addEventListener('submit', async (e) => {
            e.preventDefault();

            const autor = inputAutor.value.trim();
            const mensaje = inputMensaje.value.trim();
            if (!autor || !mensaje) return;

            btnGuardar.disabled = true;
            btnGuardar.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Publicando...';

            const ahora = new Date();
            const postId = 'local-' + Date.now();

            const postLocal = {
                id: postId,
                autor: autor,
                contenido: mensaje,
                tiempo: ahora.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                timestamp: ahora.getTime(),
                pendienteSync: true
            };

            const postParaCola = {
                id: postId,
                autor: autor,
                contenido: mensaje,
                fecha: ahora.toISOString()
            };

            try {
                // 1. Guardamos SIEMPRE primero en IndexedDB ('posts' y 'sync-posts')
                await guardarPost(postLocal);
                await guardarEnColaSync(postParaCola);
                await cargarDesdeIndexedDB();

                inputMensaje.value = '';
                modalPost.classList.add('hidden');

                // 2. Intentamos subir a Firestore con límite de 3 segundos
                if (navigator.onLine && typeof dbFirestore !== 'undefined') {
                    const envioFirestore = dbFirestore.collection('posts').add({
                        autor: autor,
                        contenido: mensaje,
                        fecha: firebase.firestore.FieldValue.serverTimestamp()
                    });

                    const timeoutRed = new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('Timeout de red: sin acceso real a internet')), 3000)
                    );

                    await Promise.race([envioFirestore, timeoutRed]);

                    // Si se completó dentro de los 3s, se subió exitosamente:
                    await eliminarPost(postId);
                    await eliminarDeColaSync(postId);
                    console.log('[App] Publicado online con éxito.');
                } else {
                    throw new Error('Navegador en modo offline');
                }
            } catch (error) {
                console.warn('[App] Sin conexión real. Dejando en cola sync-posts:', error.message);

                if ('serviceWorker' in navigator && 'SyncManager' in window) {
                    const swReg = await navigator.serviceWorker.ready;
                    await swReg.sync.register('sync-firebase-posts');
                    console.log('[App] Background Sync registrado: sync-firebase-posts');
                }
            } finally {
                btnGuardar.disabled = false;
                btnGuardar.innerHTML = '<i class="fa-solid fa-paper-plane mr-2"></i> Publicar Mensaje';
            }
        });
    }

    // PASO C: Escucha en tiempo real de Cloud Firestore y actualización de IndexedDB
    function activarEscuchaEnTiempoReal() {
        if (typeof dbFirestore === 'undefined') return;

        dbFirestore.collection('posts')
            .orderBy('fecha', 'desc')
            .onSnapshot(async (snapshot) => {
                if (snapshot.empty && !navigator.onLine) return;

                const postsNube = [];

                for (const doc of snapshot.docs) {
                    const data = doc.data();
                    let fechaTexto = 'Reciente';
                    let timestampMs = Date.now();

                    if (data.fecha && data.fecha.toDate) {
                        const dateObj = data.fecha.toDate();
                        fechaTexto = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        timestampMs = dateObj.getTime();
                    }

                    postsNube.push({
                        id: doc.id,
                        autor: data.autor || 'Anónimo',
                        contenido: data.contenido,
                        tiempo: fechaTexto,
                        timestamp: timestampMs,
                        pendienteSync: false
                    });
                }

                // Conservamos en pantalla los posts que sigan pendientes en la cola
                const pendientes = await obtenerColaSync();
                const postsPendientesFormateados = pendientes.map(p => ({
                    id: p.id,
                    autor: p.autor,
                    contenido: p.contenido,
                    tiempo: new Date(p.fecha).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    timestamp: new Date(p.fecha).getTime(),
                    pendienteSync: true
                }));

                const feedCompleto = [...postsPendientesFormateados, ...postsNube];
                feedCompleto.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

                await limpiarPostsLocales();
                for (const item of feedCompleto) {
                    await guardarPost(item);
                }
                // ACTUALIZAMOS LA CACHÉ EN MEMORIA
                postsCache = feedCompleto;

                renderizarFeed(feedCompleto);
            }, (error) => {
                console.warn('[Firestore] Modo offline o error de lectura, usando IndexedDB:', error);
                cargarDesdeIndexedDB();
            });
    }

    activarEscuchaEnTiempoReal();
});