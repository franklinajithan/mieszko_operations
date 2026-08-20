import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  type Firestore,
} from "firebase/firestore";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { getStorage, ref, uploadBytes, getDownloadURL, type FirebaseStorage } from "firebase/storage";
import config from "../../firebase-applet-config.json";

const firebaseConfig = {
  apiKey: config.apiKey,
  authDomain: config.authDomain,
  projectId: config.projectId,
  storageBucket: config.storageBucket,
  messagingSenderId: config.messagingSenderId,
  appId: config.appId,
};

const looksLikeDemo =
  !config.apiKey ||
  config.apiKey.startsWith("demo") ||
  !config.projectId ||
  config.projectId.startsWith("demo");

/** True when firebase-applet-config.json is a placeholder, not a live Firebase project. */
export const isLocalDataMode = looksLikeDemo;

const memory = new Map<string, Map<string, Record<string, unknown>>>();

function collectionMap(name: string): Map<string, Record<string, unknown>> {
  if (!memory.has(name)) memory.set(name, new Map());
  return memory.get(name)!;
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let storage: FirebaseStorage | null = null;

if (!isLocalDataMode) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  db = getFirestore(app, config.firestoreDatabaseId || "(default)");
  auth = getAuth(app);
  storage = getStorage(app);
} else if (typeof console !== "undefined") {
  console.info("Running in local data mode (demo Firebase config). Firestore network calls are disabled.");
}

export { db, auth, storage };
export const googleProvider = new GoogleAuthProvider();

export async function getCollectionDocs<T>(collectionName: string): Promise<T[]> {
  if (isLocalDataMode || !db) {
    return Array.from(collectionMap(collectionName).entries()).map(([id, data]) => ({
      id,
      ...data,
    })) as T[];
  }

  try {
    const colRef = collection(db, collectionName);
    const snapshot = await getDocs(colRef);
    return snapshot.docs.map((docSnap) => ({
      id: docSnap.id,
      ...docSnap.data(),
    })) as T[];
  } catch (err) {
    console.warn(`Firestore read error on ${collectionName}:`, err);
    return [];
  }
}

export async function addDocument<T extends object>(collectionName: string, data: T, customId?: string): Promise<string> {
  if (isLocalDataMode || !db) {
    const id = customId || `${collectionName}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    collectionMap(collectionName).set(id, {
      ...(data as object),
      createdAt: (data as { createdAt?: string }).createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return id;
  }

  try {
    if (customId) {
      const docRef = doc(db, collectionName, customId);
      await setDoc(docRef, { ...data, updatedAt: new Date().toISOString() });
      return customId;
    }
    const colRef = collection(db, collectionName);
    const docRef = await addDoc(colRef, {
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return docRef.id;
  } catch (err) {
    console.error(`Firestore write error on ${collectionName}:`, err);
    throw err;
  }
}

export async function updateDocument(collectionName: string, docId: string, data: object): Promise<void> {
  if (isLocalDataMode || !db) {
    const current = collectionMap(collectionName).get(docId) || {};
    collectionMap(collectionName).set(docId, { ...current, ...data, updatedAt: new Date().toISOString() });
    return;
  }

  try {
    const docRef = doc(db, collectionName, docId);
    await updateDoc(docRef, { ...data, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error(`Firestore update error on ${collectionName}/${docId}:`, err);
    throw err;
  }
}

export async function deleteDocument(collectionName: string, docId: string): Promise<void> {
  if (isLocalDataMode || !db) {
    collectionMap(collectionName).delete(docId);
    return;
  }

  try {
    const docRef = doc(db, collectionName, docId);
    await deleteDoc(docRef);
  } catch (err) {
    console.error(`Firestore delete error on ${collectionName}/${docId}:`, err);
    throw err;
  }
}

export const getFirestoreCollection = getCollectionDocs;
export const addFirestoreDocument = addDocument;
export const updateFirestoreDocument = updateDocument;

export async function uploadFileToStorage(file: File, folderPath: string): Promise<string> {
  if (isLocalDataMode || !storage) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  try {
    const storageRef = ref(storage, `${folderPath}/${Date.now()}_${file.name}`);
    const snapshot = await uploadBytes(storageRef, file);
    return await getDownloadURL(snapshot.ref);
  } catch (err) {
    console.warn("Firebase Storage upload failed, fallback to local Data URL:", err);
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
}
