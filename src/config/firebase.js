import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  onValue,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBy_aT8YjmrnWRmpZemUSHKUjnxJf7O6Cg",
  authDomain: "bama-poker.firebaseapp.com",
  databaseURL: "https://bama-poker-default-rtdb.firebaseio.com",
  projectId: "bama-poker",
  storageBucket: "bama-poker.firebasestorage.app",
  messagingSenderId: "307572975656",
  appId: "1:307572975656:web:343d437eb1734659b6ad1d",
  measurementId: "G-WG78W7986B",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();

export async function loginWithGoogle() {
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (err.code === "auth/popup-blocked" || err.code === "auth/cancelled-popup-request") {
      return await signInWithRedirect(auth, googleProvider);
    }
    throw err;
  }
}

export {
  getRedirectResult,
  onAuthStateChanged,
  signOut,
  ref,
  set,
  get,
  update,
  onValue,
};
