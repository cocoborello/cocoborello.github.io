// Datos de configuración de Firebase (no son secretos: van en cualquier página web).
export const FB_CONFIG = {
  apiKey: "AIzaSyCqAOEGAAnDZZcT-ACyXNYUrJZHWbK4BdI",
  authDomain: "cartera-coco.firebaseapp.com",
  projectId: "cartera-coco",
  storageBucket: "cartera-coco.firebasestorage.app",
  messagingSenderId: "757279763895",
  appId: "1:757279763895:web:aacf653e5c41023cca8c32",
};

// Formas de entrar además de Google y email. Se activan acá cuando el proveedor está configurado en
// Firebase → Authentication → Sign-in method (X necesita una app en developer.x.com; Apple, el Apple Developer Program).
export const LOGIN = { x: false, apple: false };

// Clave pública para los avisos en el celular (Web Push). La privada está solo en los secretos de GitHub (VAPID_PRIVATE).
export const PUSH_KEY = "BIyOZZLyRrk6pP349Ij8Xuno47wxmHb6dJejqiUqDq4RiRkjXHuBx72ErOL5gA87Vg_U0EuHmuEd3uyD4fdqGRo";
