import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyD1UhNK8B_gom_Nd9lPo3Op-2xcnpxixfI',
  authDomain: 'systemtokobangunan.firebaseapp.com',
  projectId: 'systemtokobangunan',
  storageBucket: 'systemtokobangunan.firebasestorage.app',
  messagingSenderId: '676442332646',
  appId: '1:676442332646:web:205e242213dad176e1ca27',
  measurementId: 'G-4XLWJJ954F',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const firestoreDb = getFirestore(firebaseApp);

export let firebaseAnalytics: Analytics | null = null;
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        firebaseAnalytics = getAnalytics(firebaseApp);
      }
    })
    .catch(() => {
      // Abaikan jika analytics tidak didukung di mode offline/WebView
    });
}
