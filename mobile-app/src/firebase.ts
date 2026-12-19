import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBADb_vYZMdlOlK1Xw8HkojH_sxeZY8kcQ",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "califnco-aquapure-4bc52.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "califnco-aquapure-4bc52",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "califnco-aquapure-4bc52.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "841673339533",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:841673339533:web:428e587a9eb3cf7253e8c4",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);