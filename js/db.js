// js/db.js - Estructura de IndexedDB con idb
const DB_NAME = 'devconnect-db';
const DB_VERSION = 2; // Versión 2 con soporte para cola offline
const STORE_NAME = 'posts';
const SYNC_STORE_NAME = 'sync-posts';

// Inicialización de la Base de Datos
const dbPromise = idb.openDB(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(SYNC_STORE_NAME)) {
            db.createObjectStore(SYNC_STORE_NAME, { keyPath: 'id' });
            console.log('[IndexedDB] Almacén de sincronización "sync-posts" creado.');
        }
    }
});

// OPERACIONES SOBRE EL FEED LOCAL ('posts')
async function guardarPost(post) {
    const db = await dbPromise;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).put(post);
    await tx.done;
    console.log('[DB] Post guardado en IndexedDB:', post.id);
}

async function obtenerPosts() {
    const db = await dbPromise;
    return await db.getAll(STORE_NAME);
}

async function eliminarPost(id) {
    const db = await dbPromise;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).delete(id);
    await tx.done;
    console.log('[DB] Post eliminado de IndexedDB:', id);
}

async function limpiarPostsLocales() {
    const db = await dbPromise;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).clear();
    await tx.done;
}

// OPERACIONES SOBRE LA COLA DE SINCRONIZACIÓN ('sync-posts')
async function guardarEnColaSync(post) {
    const db = await dbPromise;
    const tx = db.transaction(SYNC_STORE_NAME, 'readwrite');
    await tx.objectStore(SYNC_STORE_NAME).put(post);
    await tx.done;
    console.log('[DB] Post encolado en sync-posts:', post.id);
}

async function obtenerColaSync() {
    const db = await dbPromise;
    return await db.getAll(SYNC_STORE_NAME);
}

async function eliminarDeColaSync(id) {
    const db = await dbPromise;
    const tx = db.transaction(SYNC_STORE_NAME, 'readwrite');
    await tx.objectStore(SYNC_STORE_NAME).delete(id);
    await tx.done;
    console.log('[DB] Post retirado de sync-posts:', id);
}