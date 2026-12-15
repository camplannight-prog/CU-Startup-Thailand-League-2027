import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAlcz7Atc3MR6dICPHHBa3OTER8GBOTSpQ",
  authDomain: "cu-stl-ops.firebaseapp.com",
  databaseURL: "https://cu-stl-ops-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "cu-stl-ops",
  storageBucket: "cu-stl-ops.firebasestorage.app",
  messagingSenderId: "305955302935",
  appId: "1:305955302935:web:621b46dbe3a0036c5cf652"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
