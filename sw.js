// sw.js - Service Worker con Cache API y Background Sync hacia Firestore

// 1. Importamos la librería idb para acceder a IndexedDB desde el Worker
importScripts('https://cdn.jsdelivr.net/npm/idb@7/build/umd.js');

// 2. Configuración de caché estática (App Shell v2)
const CACHE_NAME = 'devconnect-shell-v2';
const STATIC_ASSETS = [
    './',
    './index.html',
    './js/app.js',
    './js/db.js',
    './js/firebase-config.js',
    './manifest.json',
    'https://cdn.jsdelivr.net/npm/idb@7/build/umd.js'
];

// 3. Constantes de configuración de Cloud Firestore REST API
const FIREBASE_PROJECT_ID = 'base-pwa-a0c3c';
const FIRESTORE_COLLECTION = 'posts';
const FIRESTORE_ENDPOINT = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${FIRESTORE_COLLECTION}`;

function formatearFechaISO(fecha) {
    if (fecha) {
        const parsed = new Date(fecha);
        if (!Number.isNaN(parsed.getTime())) {
            return parsed.toISOString();
        }
    }
    return new Date().toISOString();
}

// FASE DE INSTALACIÓN
self.addEventListener('install', event => {
    console.log('SW: Guardando recursos estáticos en la caché...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(async cache => {
                for (const asset of STATIC_ASSETS) {
                    try {
                        await cache.add(asset);
                    } catch (err) {
                        console.warn('SW: No se pudo precachear recurso opcional:', asset, err);
                    }
                }
            })
            .then(() => self.skipWaiting())
            .catch(err => console.error('SW: Falló precaché del App Shell:', err))
    );
});

// FASE DE ACTIVACIÓN: Limpieza de versiones antiguas
self.addEventListener('activate', event => {
    console.log('[SW] Activado y listo.');
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
            );
        }).then(() => self.clients.claim())
    );
});

// FASE FETCH: Estrategia Cache First
self.addEventListener('fetch', event => {
    // No interceptamos peticiones que no sean GET ni llamadas directas a las APIs de Google
    if (
        event.request.method !== 'GET' ||
        event.request.url.includes('firestore.googleapis.com') ||
        event.request.url.includes('googleapis.com')
    ) {
        return;
    }

    event.respondWith(
        caches.match(event.request).then(cachedResponse => {
            return cachedResponse || fetch(event.request);
        })
    );
});

// BACKGROUND SYNC: Sincronización en segundo plano con Cloud Firestore
self.addEventListener('sync', event => {
    console.log('[SW-Sync] Evento de sincronización detectado:', event.tag);

    if (event.tag === 'sync-firebase-posts') {
        event.waitUntil(sincronizarPostsConFirestore());
    }
});

async function sincronizarPostsConFirestore() {
    try {
        const db = await idb.openDB('devconnect-db', 2);
        const postsPendientes = await db.getAll('sync-posts');

        if (postsPendientes.length === 0) {
            console.log('[SW-Sync] No hay publicaciones pendientes en la cola local.');
            return;
        }

        console.log(`[SW-Sync] Sincronizando ${postsPendientes.length} publicaciones pendientes...`);

        for (const post of postsPendientes) {
            const texto = post.contenido || post.mensaje || '';
            const payloadFirestore = {
                fields: {
                    autor: { stringValue: post.autor || 'Desarrollador PWA' },
                    contenido: { stringValue: texto },
                    fecha: { timestampValue: formatearFechaISO(post.fecha) }
                }
            };

            const respuesta = await fetch(FIRESTORE_ENDPOINT, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payloadFirestore)
            });

            if (respuesta.ok) {
                const data = await respuesta.json();
                console.log('[SW-Sync] ¡Éxito! Documento creado en Firestore:', data.name);

                // Eliminamos el registro de la cola offline 'sync-posts'
                const txSync = db.transaction('sync-posts', 'readwrite');
                await txSync.objectStore('sync-posts').delete(post.id);
                await txSync.done;

                // Eliminamos también el registro temporal local de 'posts'
                const txPosts = db.transaction('posts', 'readwrite');
                await txPosts.objectStore('posts').delete(post.id);
                await txPosts.done;

                console.log(`[SW-Sync] Publicación ${post.id} retirada de la cola offline.`);
            } else {
                const errorDetalle = await respuesta.text();
                console.error('[SW-Sync] Error devuelto por Firestore REST API:', errorDetalle);
                throw new Error('Fallo al sincronizar con Firestore');
            }
        }

        console.log('[SW-Sync] Cola offline vaciada y sincronizada con éxito.');
    } catch (error) {
        console.error('[SW-Sync] Fallo en el proceso de sincronización:', error);
        throw error; // Permite al navegador reintentar el sync más tarde si la red falló
    }
}