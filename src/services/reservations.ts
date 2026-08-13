import { collection, getDocs, getDoc, doc, updateDoc, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Reservation, ReservationStatus } from '@/types';
import { recordCompletedReservation } from './monthlySales';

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

  return querySnapshot.docs.map((docSnap) => {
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
 */
export async function updateReservationStatus(id: string, status: ReservationStatus): Promise<Reservation> {
  const docRef = doc(db, 'reservations', id);
  await updateDoc(docRef, { status });
  const reservation = await getReservationById(id);

  if (status === 'completed') {
    await recordCompletedReservation(reservation);
  }

  return reservation;
}
