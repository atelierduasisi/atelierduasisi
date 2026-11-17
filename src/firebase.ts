import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDeBr17qnYM_re7vTtmR645rQaelHyATfI",
  authDomain: "atelier-duasisi.firebaseapp.com",
  projectId: "atelier-duasisi",
  storageBucket: "atelier-duasisi.firebasestorage.app",
  messagingSenderId: "959262910482",
  appId: "1:959262910482:web:e2be2803ea858abfac10cb",
  measurementId: "G-F0D2R386PT",
};

// Inisialisasi Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
