// js/db.js - Persistencia local con IndexedDB (v3: posts, sync-posts y perfil)

const DB_NAME = 'devconnect-db';
const DB_VERSION = 3;

const STORE_NAME = 'posts';
const SYNC_STORE_NAME = 'sync-posts';
const PROFILE_STORE = 'perfil';

const dbPromise = idb.openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(SYNC_STORE_NAME)) {
            db.createObjectStore(SYNC_STORE_NAME, { keyPath: 'id' });
        }
        // Versión 3: Almacén para el perfil del usuario local
        if (!db.objectStoreNames.contains(PROFILE_STORE)) {
            db.createObjectStore(PROFILE_STORE, { keyPath: 'id' });
            console.log('[IndexedDB] Almacén "perfil" creado.');
        }
    }
});

// Funciones CRUD para posts locales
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
}

async function limpiarPostsLocales() {
    const db = await dbPromise;
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).clear();
    await tx.done;
}

// Funciones CRUD para la cola de Background Sync ('sync-posts')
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
}

// Funciones CRUD para el perfil local
async function guardarPerfilLocal(datosPerfil) {
    const db = await dbPromise;
    const tx = db.transaction(PROFILE_STORE, 'readwrite');
    await tx.objectStore(PROFILE_STORE).put(datosPerfil);
    await tx.done;
    console.log('[DB] Perfil guardado localmente en IndexedDB.');
}

async function obtenerPerfilLocal() {
    const db = await dbPromise;
    return await db.get(PROFILE_STORE, 'usuario_activo');
}