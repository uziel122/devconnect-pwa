// js/app.js - Integración Cloud Firestore + onSnapshot + Offline Fallback

if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
        try {
            const reg = await navigator.serviceWorker.register('./sw.js');
            console.log('[App] Service Worker registrado:', reg.scope);
        } catch (err) {
            console.error('[App] Error al registrar Service Worker:', err);
        }
    });
}

// 1. Escuchar cambios en tiempo real desde Cloud Firestore con onSnapshot
function escucharPostsEnTiempoReal() {
    const feedContainer = document.getElementById('feed');
    if (!feedContainer) return;

    if (typeof dbFirestore === 'undefined') {
        console.error('[Firestore] dbFirestore no está disponible.');
        return;
    }

    dbFirestore.collection('posts')
        .orderBy('creadoEn', 'desc')
        .onSnapshot((snapshot) => {
            feedContainer.innerHTML = '';

            if (snapshot.empty) {
                feedContainer.innerHTML = '<p class="text-center text-gray-500 py-8">No hay publicaciones en Firestore todavía.</p>';
                return;
            }

            snapshot.forEach((doc) => {
                const post = doc.data();
                const texto = post.contenido || post.mensaje || '';
                feedContainer.innerHTML += `
                    <article class="bg-white p-4 rounded-lg shadow mb-4 flex justify-between items-start">
                        <div>
                            <div class="flex items-center mb-1">
                                <span class="font-bold text-gray-800 text-sm mr-2">${post.autor || 'Sin autor'}</span>
                                <span class="text-xs text-gray-400">${post.fecha || ''}</span>
                            </div>
                            <p class="text-gray-700">${texto}</p>
                        </div>
                        <button onclick="borrarPostFirestore('${doc.id}')" class="text-red-500 hover:text-red-700 text-xs p-1" title="Eliminar">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </article>
                `;
            });
        }, (error) => {
            console.error('[Firestore] Error en onSnapshot:', error);
            feedContainer.innerHTML = '<p class="text-center text-red-500 py-8">Error al escuchar publicaciones en tiempo real.</p>';
        });
}

async function borrarPostFirestore(id) {
    if (typeof dbFirestore === 'undefined') return;
    try {
        await dbFirestore.collection('posts').doc(id).delete();
        console.log('[Firestore] Documento eliminado:', id);
    } catch (error) {
        console.error('[Firestore] Error al eliminar documento:', error);
    }
}

// 2. Publicar en Firestore (con respaldo en IndexedDB / Background Sync si falla o no hay red)
async function procesarNuevoPost(autor, mensaje) {
    const nuevoPost = {
        id: Date.now().toString(),
        autor: autor || 'Estudiante PWA',
        contenido: mensaje,
        mensaje: mensaje,
        fecha: new Date().toLocaleTimeString(),
        creadoEn: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (navigator.onLine && typeof dbFirestore !== 'undefined') {
        try {
            const docRef = await dbFirestore.collection('posts').add(nuevoPost);
            console.log('[Firestore] Publicación guardada con ID:', docRef.id);
            return;
        } catch (error) {
            console.warn('[Firestore] Falló el envío directo, guardando localmente:', error);
        }
    }

    if (typeof guardarPost === 'function') {
        await guardarPost(nuevoPost);
    }
    if ('serviceWorker' in navigator && 'SyncManager' in window && typeof guardarEnColaSync === 'function') {
        const registration = await navigator.serviceWorker.ready;
        await guardarEnColaSync(nuevoPost);
        await registration.sync.register('sync-nuevos-posts');
        console.log('[App] Tarea de Background Sync registrada con éxito.');
    }
}

// 3. Control del modal y envío del formulario
document.addEventListener('DOMContentLoaded', () => {
    escucharPostsEnTiempoReal();

    const modal = document.getElementById('modal-post');
    const btnAbrir = document.getElementById('btn-nuevo-post');
    const btnCerrar = document.getElementById('btn-cerrar-modal');
    const form = document.getElementById('form-firestore-test');

    btnAbrir?.addEventListener('click', () => modal?.classList.remove('hidden'));
    btnCerrar?.addEventListener('click', () => modal?.classList.add('hidden'));

    modal?.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
    });

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const autor = document.getElementById('input-autor').value.trim();
        const mensaje = document.getElementById('input-mensaje').value.trim();
        if (!mensaje) return;

        await procesarNuevoPost(autor, mensaje);
        form.reset();
        modal?.classList.add('hidden');
    });
});