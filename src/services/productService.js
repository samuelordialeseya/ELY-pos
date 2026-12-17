import { 
  collection, 
  query, 
  orderBy, 
  onSnapshot, 
  doc, 
  writeBatch,
  increment,
  serverTimestamp
} from "firebase/firestore";
import { db } from "../firebaseClient";
import { getStorePaths } from "./dbPaths";

/**
 * Real-time listener for store product catalog with optional Firestore cache/pending metadata callback.
 */
export function listenToProducts(user, isOwnerAccount, onData, onError, onMeta) {
  if (!user) return () => {};
  const { productsPath } = getStorePaths(user, isOwnerAccount);

  const qProducts = query(collection(db, productsPath), orderBy("name"));
  return onSnapshot(qProducts, { includeMetadataChanges: true }, (snapshot) => {
    const list = [];
    snapshot.forEach((d) => {
      list.push({ id: d.id, ...d.data() });
    });
    onData(list);
    if (onMeta) {
      const pendingCount = snapshot.docs.filter((d) => d.metadata.hasPendingWrites).length;
      onMeta({
        fromCache: snapshot.metadata.fromCache,
        pendingCount
      });
    }
  }, (err) => {
    console.error("Products listener error:", err);
    if (onError) onError(err);
  });
}

// The price list version goes up (and its date updates) whenever a price changes or a
// product is added or deleted. It is saved in the same batch as the product change.
function bumpPriceList(batch, settingsDocRef) {
  batch.set(
    settingsDocRef,
    { pricelist_version: increment(1), pricelist_updated_at: serverTimestamp() },
    { merge: true }
  );
}

export async function addProductRecord(user, isOwnerAccount, productData) {
  const { productsPath, settingsDocRef } = getStorePaths(user, isOwnerAccount);
  const docRef = doc(collection(db, productsPath));
  const batch = writeBatch(db);
  batch.set(docRef, productData);
  bumpPriceList(batch, settingsDocRef);
  await batch.commit();
  return docRef.id;
}

export async function updateProductRecord(user, isOwnerAccount, productId, updates, { priceChanged = false } = {}) {
  const { productsPath, settingsDocRef } = getStorePaths(user, isOwnerAccount);
  const batch = writeBatch(db);
  batch.update(doc(db, productsPath, productId), updates);
  if (priceChanged) bumpPriceList(batch, settingsDocRef);
  await batch.commit();
}

export async function deleteProductRecord(user, isOwnerAccount, productId) {
  const { productsPath, settingsDocRef } = getStorePaths(user, isOwnerAccount);
  const batch = writeBatch(db);
  batch.delete(doc(db, productsPath, productId));
  bumpPriceList(batch, settingsDocRef);
  await batch.commit();
}
