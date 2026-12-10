// js/app.js - Renderizado Dinámico y Background Sync

// 1. Registrar el Service Worker al cargar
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

// 2. Leer desde IndexedDB y pintar en el feed
async function cargarYRenderizarPosts() {
    const feedContainer = document.getElementById('feed');
    if (!feedContainer) return;

    const posts = await obtenerPosts();
    feedContainer.innerHTML = '';

    if (posts.length === 0) {
        feedContainer.innerHTML = '<p class="text-center text-gray-500 py-4">No hay publicaciones locales.</p>';
        return;
    }

    posts.forEach(post => {
        feedContainer.innerHTML += `
            <article class="bg-white p-4 rounded-lg shadow mb-4 flex justify-between items-start">
                <div>
                    <div class="flex items-center mb-1">
                        <span class="font-bold text-gray-800 text-sm mr-2">${post.autor}</span>
                        <span class="text-xs text-gray-400">${post.fecha || ''}</span>
                    </div>
                    <p class="text-gray-700">${post.contenido}</p>
                </div>
                <button onclick="borrarPostHandler('${post.id}')" class="text-red-500 hover:text-red-700 text-xs p-1">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </article>
        `;
    });
}

async function borrarPostHandler(id) {
    await eliminarPost(id);
    await cargarYRenderizarPosts();
}

// 3. Función principal (sirve tanto para el formulario como para la consola)
async function procesarNuevoPost(autor, contenido) {
    const nuevoPost = {
        id: Date.now().toString(),
        autor: autor || 'Estudiante PWA',
        contenido: contenido,
        fecha: new Date().toLocaleTimeString()
    };

    // Guardamos localmente en el feed para actualización visual inmediata
    await guardarPost(nuevoPost);
    await cargarYRenderizarPosts();

    // Verificamos soporte de Background Sync y Service Worker
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
        try {
            const registration = await navigator.serviceWorker.ready;
            // Usamos el nombre exacto de tu función en js/db.js
            await guardarEnColaSync(nuevoPost);
            // Registramos la etiqueta de sincronización
            await registration.sync.register('sync-nuevos-posts');
            console.log('[App] Tarea de Background Sync registrada con éxito.');
        } catch (error) {
            console.warn('[App] Error al registrar Sync, intentando envío normal:', error);
            enviarAlServidor(nuevoPost);
        }
    } else {
        enviarAlServidor(nuevoPost);
    }
}

async function enviarAlServidor(post) {
    console.log('[API] Enviando post al servidor en tiempo real:', post);
}

// 4. Eventos del DOM (Modal y Formulario reales de tu index.html)
document.addEventListener('DOMContentLoaded', () => {
    cargarYRenderizarPosts();

    const modal = document.getElementById('modal-post');
    const btnAbrir = document.getElementById('btn-nuevo-post');
    const btnCerrar = document.getElementById('btn-cerrar-modal');
    const form = document.getElementById('form-firestore-test');

    btnAbrir?.addEventListener('click', () => modal?.classList.remove('hidden'));
    btnCerrar?.addEventListener('click', () => modal?.classList.add('hidden'));

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const autor = document.getElementById('input-autor').value.trim();
        const contenido = document.getElementById('input-mensaje').value.trim();
        if (!contenido) return;

        await procesarNuevoPost(autor, contenido);
        form.reset();
        modal?.classList.add('hidden');
    });
});

// Función expuesta para probar directo desde consola sin await
window.probarSync = (autor = 'Uziel', mensaje = 'Prueba Semana 9 offline') => {
    procesarNuevoPost(autor, mensaje);
};