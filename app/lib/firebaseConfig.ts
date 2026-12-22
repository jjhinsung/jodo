import type { FirebaseOptions } from "firebase/app";

// The web config from the Firebase console (Project settings → Your apps).
// These values are public by design: firestore.rules is what protects the data.
// Set this to null to turn accounts off; Jodo then works entirely in the browser.
export const firebaseConfig: FirebaseOptions | null = {
  apiKey: "AIzaSyDXO9DO-LzyvF_bfnvcJ306BwHEhlFVLMQ",
  authDomain: "jodo-4510b.firebaseapp.com",
  projectId: "jodo-4510b",
  storageBucket: "jodo-4510b.firebasestorage.app",
  messagingSenderId: "139071830678",
  appId: "1:139071830678:web:a424849c9d5cf44e17e0b7",
};
