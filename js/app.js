// js/app.js - Lógica del Cliente con Estrategia Offline-First y Background Sync

let postsCache = [];

// 1. Registro del Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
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

        postsCache = postsLocales;
        renderizarFeed(postsCache);
    } catch (error) {
        console.error('[IndexedDB] Error al leer posts locales:', error);
    }
}

// Lógica de búsqueda y filtrado en el cliente
function inicializarBuscador() {
    const navBuscar = document.getElementById('nav-buscar');
    const barraBusqueda = document.getElementById('barra-busqueda');
    const inputBusqueda = document.getElementById('input-busqueda');
    const btnLimpiar = document.getElementById('btn-limpiar-busqueda');

    if (!navBuscar || !barraBusqueda || !inputBusqueda) return;

    navBuscar.addEventListener('click', async () => {
        const estaOculta = barraBusqueda.classList.contains('hidden');

        if (estaOculta) {
            barraBusqueda.classList.remove('hidden');
            inputBusqueda.focus();
        } else {
            barraBusqueda.classList.add('hidden');
            inputBusqueda.value = '';
            if (btnLimpiar) btnLimpiar.classList.add('hidden');

            if (postsCache.length > 0) {
                renderizarFeed(postsCache);
            } else {
                await cargarDesdeIndexedDB();
            }
        }
    });

    inputBusqueda.addEventListener('input', (e) => {
        const termino = e.target.value.toLowerCase().trim();

        if (btnLimpiar) {
            btnLimpiar.classList.toggle('hidden', termino.length === 0);
        }

        if (!termino) {
            renderizarFeed(postsCache);
            return;
        }

        const filtrados = postsCache.filter(post => {
            const autor = (post.autor || '').toLowerCase();
            const contenido = (post.contenido || '').toLowerCase();
            return autor.includes(termino) || contenido.includes(termino);
        });

        renderizarFeed(filtrados);
    });

    if (btnLimpiar) {
        btnLimpiar.addEventListener('click', () => {
            inputBusqueda.value = '';
            btnLimpiar.classList.add('hidden');
            inputBusqueda.focus();
            renderizarFeed(postsCache);
        });
    }
}

// Lógica del perfil con persistencia local + Firestore
function inicializarPerfil() {
    const navPerfil = document.getElementById('nav-perfil');
    const modalPerfil = document.getElementById('modal-perfil');
    const btnCerrarPerfil = document.getElementById('btn-cerrar-perfil');
    const formPerfil = document.getElementById('form-perfil');
    const inputNombre = document.getElementById('perfil-nombre');
    const inputRol = document.getElementById('perfil-rol');
    const inputBio = document.getElementById('perfil-bio');
    const avatar = document.getElementById('avatar-perfil');
    const inputAutorModalPost = document.getElementById('input-autor');

    if (!navPerfil || !modalPerfil || !formPerfil) return;

    function actualizarAvatarVisual(nombre) {
        if (avatar && nombre) {
            avatar.textContent = nombre.charAt(0).toUpperCase();
        }
    }

    navPerfil.addEventListener('click', async () => {
        modalPerfil.classList.remove('hidden');

        if (typeof obtenerPerfilLocal === 'function') {
            const perfilGuardado = await obtenerPerfilLocal();
            if (perfilGuardado) {
                inputNombre.value = perfilGuardado.nombre || '';
                inputRol.value = perfilGuardado.rol || '';
                inputBio.value = perfilGuardado.bio || '';
                actualizarAvatarVisual(perfilGuardado.nombre);
            }
        }
    });

    if (btnCerrarPerfil) {
        btnCerrarPerfil.addEventListener('click', () => modalPerfil.classList.add('hidden'));
    }

    modalPerfil.addEventListener('click', (e) => {
        if (e.target === modalPerfil) modalPerfil.classList.add('hidden');
    });

    formPerfil.addEventListener('submit', async (e) => {
        e.preventDefault();

        const nombre = inputNombre.value.trim();
        const rol = inputRol.value.trim();
        const bio = inputBio.value.trim();
        if (!nombre) return;

        const datosPerfil = {
            id: 'usuario_activo',
            nombre,
            rol,
            bio,
            actualizado: new Date().toISOString()
        };

        if (typeof guardarPerfilLocal === 'function') {
            await guardarPerfilLocal(datosPerfil);
        }
        actualizarAvatarVisual(nombre);

        if (inputAutorModalPost) {
            inputAutorModalPost.value = nombre;
        }

        if (navigator.onLine && typeof dbFirestore !== 'undefined') {
            try {
                await dbFirestore.collection('perfiles').doc('usuario_activo').set({
                    nombre,
                    rol,
                    bio,
                    fechaActualizacion: firebase.firestore.FieldValue.serverTimestamp()
                });
                console.log('[Firestore] Perfil sincronizado exitosamente en la nube.');
            } catch (err) {
                console.warn('[Firestore] Error al sincronizar perfil en la nube:', err);
            }
        } else {
            console.log('[App] Guardado solo en local (modo offline).');
        }

        modalPerfil.classList.add('hidden');
        alert('¡Perfil actualizado con éxito!');
    });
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

    if (btnNuevoPost && modalPost) {
        btnNuevoPost.addEventListener('click', () => {
            modalPost.classList.remove('hidden');
            inputAutor?.focus();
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

    if (btnSyncManual) {
        btnSyncManual.addEventListener('click', async () => {
            if ('serviceWorker' in navigator && 'SyncManager' in window) {
                const swReg = await navigator.serviceWorker.ready;
                await swReg.sync.register('sync-firebase-posts');
                alert('Sincronización en segundo plano solicitada.');
            } else {
                await cargarDesdeIndexedDB();
            }
        });
    }

    inicializarBuscador();
    inicializarPerfil();

    // Renderizamos inmediatamente el contenido local
    cargarDesdeIndexedDB();

    // Envío con estrategia Offline-First y Timeout de 3 segundos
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
                autor,
                contenido: mensaje,
                tiempo: ahora.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                timestamp: ahora.getTime(),
                pendienteSync: true
            };

            const postParaCola = {
                id: postId,
                autor,
                contenido: mensaje,
                fecha: ahora.toISOString()
            };

            try {
                await guardarPost(postLocal);
                await guardarEnColaSync(postParaCola);
                await cargarDesdeIndexedDB();

                inputMensaje.value = '';
                modalPost.classList.add('hidden');

                if (navigator.onLine && typeof dbFirestore !== 'undefined') {
                    const envioFirestore = dbFirestore.collection('posts').add({
                        autor,
                        contenido: mensaje,
                        fecha: firebase.firestore.FieldValue.serverTimestamp()
                    });

                    const timeoutRed = new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('Timeout de red: sin acceso real a internet')), 3000)
                    );

                    await Promise.race([envioFirestore, timeoutRed]);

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

    // Escucha en tiempo real de Cloud Firestore y actualización de IndexedDB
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

                postsCache = feedCompleto;
                renderizarFeed(feedCompleto);
            }, (error) => {
                console.warn('[Firestore] Modo offline o error de lectura, usando IndexedDB:', error);
                cargarDesdeIndexedDB();
            });
    }

    activarEscuchaEnTiempoReal();
});