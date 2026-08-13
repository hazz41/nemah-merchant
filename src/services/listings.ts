import {
  collection,
  addDoc,
  getDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  onSnapshot,
  runTransaction,
  DocumentData,
  QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Listing, CreateListingPayload, SurplusBag, BagType } from '@/types';

/**
 * Maps a raw Firestore "listings" doc to the SurplusBag shape used across the UI.
 */
function mapListingDoc(docSnap: QueryDocumentSnapshot<DocumentData>): SurplusBag {
  const data = docSnap.data();

  const originalPrice = data.originalPrice || 0;
  const discountedPrice = data.discountedPrice || 0;
  const discountPercent = originalPrice > 0 ? Math.round((1 - discountedPrice / originalPrice) * 100) : 0;

  return {
    id: docSnap.id,
    storeId: data.restaurantId || '',
    name: data.title || '',
    description: data.description || '',
    originalPrice,
    discountedPrice,
    discountPercent,
    imageUrl: data.imageUrl || 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=600&h=400&fit=crop',
    // Same fallback as the mobile app's mapper — the two used to disagree
    // ('Mixed' here vs 'meal' there) for one and the same untyped listing.
    bagType: (data.bagType || 'meal') as BagType,
    quantityRemaining: data.quantity || 0,
    pickupStart: data.pickupStart || '18:00',
    pickupEnd: data.pickupEnd || '21:00',
    isAvailable: data.isAvailable || false,
  };
}

/**
 * Creates a new listing in the Firestore "listings" collection.
 */
export async function createListing(payload: CreateListingPayload): Promise<Listing> {
  const listingsRef = collection(db, 'listings');

  const newListingData = {
    title: payload.title,
    description: payload.description,
    originalPrice: payload.originalPrice,
    discountedPrice: payload.discountedPrice,
    quantity: payload.quantity,
    imageUrl: payload.imageUrl,
    restaurantId: payload.restaurantId,
    createdAt: serverTimestamp(),
    isAvailable: payload.isAvailable,
    ...(payload.bagType && { bagType: payload.bagType }),
    ...(payload.pickupStart && { pickupStart: payload.pickupStart }),
    ...(payload.pickupEnd && { pickupEnd: payload.pickupEnd }),
  };

  const docRef = await addDoc(listingsRef, newListingData);

  return {
    id: docRef.id,
    ...newListingData,
    createdAt: new Date().toISOString(),
  } as Listing;
}

/**
 * Fetches a single listing by its Firestore document ID.
 */
export async function getListingById(id: string): Promise<SurplusBag> {
  const docRef = doc(db, 'listings', id);
  const docSnap = await getDoc(docRef);

  if (!docSnap.exists()) {
    throw new Error(`Listing ${id} not found`);
  }

  return mapListingDoc(docSnap as QueryDocumentSnapshot<DocumentData>);
}

/**
 * Subscribes to all listings for a specific restaurant in real-time — shared
 * live with the mobile app's identical subscription in (kitchen)/menu.tsx.
 */
export function subscribeToListingsByRestaurant(
  restaurantId: string,
  callback: (bags: SurplusBag[]) => void,
): () => void {
  const listingsRef = collection(db, 'listings');
  const q = query(listingsRef, where('restaurantId', '==', restaurantId));

  return onSnapshot(q, (querySnapshot) => {
    callback(querySnapshot.docs.map(mapListingDoc));
  });
}

/**
 * Updates the availability status of a specific listing.
 */
export async function updateListingAvailability(
  id: string,
  isAvailable: boolean,
  currentQuantity: number,
): Promise<void> {
  const docRef = doc(db, 'listings', id);
  const updates: { isAvailable: boolean; quantity?: number } = { isAvailable };

  if (isAvailable && currentQuantity <= 0) {
    updates.quantity = 1;
  }

  await updateDoc(docRef, updates);
}

/**
 * Updates editable fields of a listing.
 */
export async function updateListing(
  id: string,
  payload: {
    title?: string;
    description?: string;
    originalPrice?: number;
    discountedPrice?: number;
    bagType?: string;
    imageUrl?: string;
    pickupStart?: string;
    pickupEnd?: string;
  },
): Promise<void> {
  const docRef = doc(db, 'listings', id);
  await updateDoc(docRef, payload);
}

/**
 * Adjusts the quantity of a listing by a delta (positive = add, negative = remove).
 * Ensures quantity never drops below 0. Sets isAvailable based on new quantity.
 */
export async function adjustListingQuantity(id: string, delta: number): Promise<void> {
  const listingRef = doc(db, 'listings', id);
  await runTransaction(db, async (transaction) => {
    const docSnap = await transaction.get(listingRef);
    if (!docSnap.exists()) throw new Error('Listing not found');
    const currentQty = docSnap.data().quantity || 0;
    const newQty = Math.max(0, currentQty + delta);
    transaction.update(listingRef, {
      quantity: newQty,
      isAvailable: newQty > 0,
    });
  });
}

/**
 * Permanently deletes a listing from Firestore.
 */
export async function deleteListing(id: string): Promise<void> {
  const docRef = doc(db, 'listings', id);
  await deleteDoc(docRef);
}
