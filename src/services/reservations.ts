import {
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  query,
  where,
  onSnapshot,
  DocumentData,
  QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Reservation, ReservationStatus } from '@/types';
import { adjustListingQuantity } from './listings';
import { recordCompletedReservation } from './monthlySales';

/**
 * Maps a raw Firestore "reservations" doc to the Reservation shape used across the UI.
 */
function mapReservationDoc(docSnap: QueryDocumentSnapshot<DocumentData>): Reservation {
  const data = docSnap.data();
  return {
    id: docSnap.id,
    customerId: data.customerId,
    customerName: data.customerName,
    storeId: data.storeId,
    storeName: data.storeName,
    items: data.items,
    status: data.status,
    total: data.total,
    savedAmount: data.savedAmount ?? 0,
    pickupCode: data.pickupCode,
    pickupWindow: data.pickupWindow,
    notes: data.notes,
    createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
  } as Reservation;
}

/**
 * Fetches reservations, optionally filtered by storeId.
 */
export async function getReservations(filter?: { storeId?: string }): Promise<Reservation[]> {
  const reservationsRef = collection(db, 'reservations');
  let q = query(reservationsRef);

  if (filter?.storeId) {
    q = query(q, where('storeId', '==', filter.storeId));
  }

  const querySnapshot = await getDocs(q);

  return querySnapshot.docs.map(mapReservationDoc);
}

/**
 * Subscribes to all reservations for a given store in real-time — the same
 * subscription the mobile app runs, and what drives the dashboard's new-order
 * alerts. Returns an unsubscribe function.
 */
export function subscribeToStoreReservations(
  storeId: string,
  callback: (reservations: Reservation[]) => void,
): () => void {
  const reservationsRef = collection(db, 'reservations');
  const q = query(reservationsRef, where('storeId', '==', storeId));

  return onSnapshot(q, (querySnapshot) => {
    callback(querySnapshot.docs.map(mapReservationDoc));
  });
}

/**
 * Fetches a single reservation by ID.
 */
export async function getReservationById(id: string): Promise<Reservation> {
  const docRef = doc(db, 'reservations', id);
  const docSnap = await getDoc(docRef);

  if (!docSnap.exists()) {
    throw new Error(`Reservation ${id} not found`);
  }

  const data = docSnap.data();
  return {
    id: docSnap.id,
    ...data,
    createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt,
  } as Reservation;
}

/**
 * Updates the status of an existing reservation.
 *
 * Note this does NOT restock a cancellation — use `cancelReservation` for
 * that, which is what the Reject button goes through.
 */
export async function updateReservationStatus(id: string, status: ReservationStatus): Promise<Reservation> {
  const docRef = doc(db, 'reservations', id);
  const before = await getReservationById(id);

  // Completing an already-completed reservation a second time would add its
  // revenue to the month's total twice over.
  if (status === 'completed' && before.status === 'completed') return before;

  await updateDoc(docRef, { status });
  const reservation = await getReservationById(id);

  if (status === 'completed') {
    await recordCompletedReservation(reservation);
  }

  return reservation;
}

/**
 * Cancels a reservation and returns its items to their listings.
 *
 * A merchant rejecting an order used to go straight through
 * `updateReservationStatus('cancelled')`, which wrote the status and nothing
 * else — the reserved units were simply gone, and a one-unit bag rejected once
 * stayed sold out forever. Mirrors the mobile app's `cancelReservation`.
 */
export async function cancelReservation(id: string): Promise<Reservation> {
  const reservation = await getReservationById(id);

  // Cancelling something already finished would restock it a second time —
  // inventing inventory outright in the 'completed' case, where the food has
  // already been handed over.
  if (reservation.status === 'cancelled' || reservation.status === 'completed') return reservation;

  const docRef = doc(db, 'reservations', id);
  await updateDoc(docRef, { status: 'cancelled' as ReservationStatus });

  for (const item of reservation.items) {
    if (item.bagId) {
      try {
        await adjustListingQuantity(item.bagId, item.quantity);
      } catch (err) {
        console.error(`Failed to restock bag ${item.bagId}`, err);
      }
    }
  }

  return { ...reservation, status: 'cancelled' };
}
