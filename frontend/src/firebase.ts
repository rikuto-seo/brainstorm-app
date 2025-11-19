// src/firebase.ts
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyAeJe5ra-EXkESRS4WFOh2-A6m2yAbJWnA",
  authDomain: "brainstorm-app-6dffc.firebaseapp.com",
  projectId: "brainstorm-app-6dffc",
  storageBucket: "brainstorm-app-6dffc.firebasestorage.app",  // ← これが正解
  messagingSenderId: "773642293861",
  appId: "1:773642293861:web:c152e662f347b12e22ac8c",
  measurementId: "G-BL5TR602WZ",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
