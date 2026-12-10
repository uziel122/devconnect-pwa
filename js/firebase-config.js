// js/firebase-config.js - Inicialización de Firebase en la PWA

const firebaseConfig = {
  apiKey: "AIzaSyBT7wcOt0-upO8kc7Xjs3RwS6j5cVQfWhE",
  authDomain: "base-pwa-a0c3c.firebaseapp.com",
  projectId: "base-pwa-a0c3c",
  storageBucket: "base-pwa-a0c3c.firebasestorage.app",
  messagingSenderId: "810265113992",
  appId: "1:810265113992:web:57cb95ae6664fbd6eb763d"
};

// Inicializamos Firebase
firebase.initializeApp(firebaseConfig);

// Obtenemos referencia al servicio de Cloud Firestore
const dbFirestore = firebase.firestore();

console.log('[Firebase] Conexión establecida con el proyecto:', firebaseConfig.projectId);