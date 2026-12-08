import { initializeApp } from "firebase/app";
import { 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager 
} from "firebase/firestore";
import { getAuth, GoogleAuthProvider, browserLocalPersistence, setPersistence, connectAuthEmulator } from "firebase/auth";

export const localDeliveryEnabled = import.meta.env.VITE_DELIVERY_LOCAL === "true";
const firebaseConfig = localDeliveryEnabled ? {
  apiKey: "demo-ely-delivery",
  authDomain: "demo-ely-delivery.firebaseapp.com",
  projectId: "demo-ely-delivery"
} : {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);

// Initialize Firestore with IndexedDB persistent local cache and multi-tab synchronization.
// When the app reloads, data is read from the local device cache instead of hitting the cloud for billable reads.
export const db = initializeFirestore(app, {
  ...(localDeliveryEnabled ? {
    host: window.location.host,
    ssl: window.location.protocol === "https:",
    experimentalForceLongPolling: true
  } : {}),
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});
export const auth = getAuth(app);
if (localDeliveryEnabled) {
  connectAuthEmulator(auth, window.location.origin, { disableWarnings: true });
}
export const googleProvider = new GoogleAuthProvider();

// Hardcoded store owner account — binds to Dad's live Firestore data
export const OWNER_EMAIL = "samuelordialesyt@gmail.com";

// Set persistent login so the store iPad stays signed in across reloads
setPersistence(auth, browserLocalPersistence).catch(console.error);
