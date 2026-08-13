import { collection, doc, getDocs, increment, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { MonthlySales, Reservation } from '@/types';
import { getReservations } from './reservations';

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function rollupId(storeId: string, key: string): string {
  return `${storeId}_${key}`;
}

function itemCount(reservation: Reservation): number {
  return reservation.items.reduce((sum, item) => sum + item.quantity, 0);
}

/**
 * Increments the store's rollup doc for the month a completed reservation
 * falls in. Called once, right after a reservation transitions to
 * 'completed' — never on other status changes, so a reservation only ever
 * contributes to the total once.
 */
export async function recordCompletedReservation(reservation: Reservation): Promise<void> {
  const createdAt = new Date(reservation.createdAt);
  const key = monthKey(createdAt);
  const docRef = doc(db, 'monthlySales', rollupId(reservation.storeId, key));

  await setDoc(
    docRef,
    {
      storeId: reservation.storeId,
      storeName: reservation.storeName,
      month: key,
      year: createdAt.getFullYear(),
      monthIndex: createdAt.getMonth(),
      totalRevenue: increment(reservation.total),
      orderCount: increment(1),
      itemsSold: increment(itemCount(reservation)),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

/**
 * Fetches a store's trailing N months of sales (oldest to newest), filling
 * in zero-value months where no rollup doc exists yet.
 */
export async function getMonthlySales(storeId: string, monthsBack = 6): Promise<MonthlySales[]> {
  const salesRef = collection(db, 'monthlySales');
  const q = query(salesRef, where('storeId', '==', storeId));
  const snapshot = await getDocs(q);

  const byMonth = new Map<string, MonthlySales>();
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    byMonth.set(data.month, {
      storeId: data.storeId,
      storeName: data.storeName,
      month: data.month,
      year: data.year,
      monthIndex: data.monthIndex,
      totalRevenue: data.totalRevenue ?? 0,
      orderCount: data.orderCount ?? 0,
      itemsSold: data.itemsSold ?? 0,
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : data.updatedAt,
    });
  }

  const now = new Date();
  const result: MonthlySales[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d);
    result.push(
      byMonth.get(key) ?? {
        storeId,
        storeName: '',
        month: key,
        year: d.getFullYear(),
        monthIndex: d.getMonth(),
        totalRevenue: 0,
        orderCount: 0,
        itemsSold: 0,
      }
    );
  }
  return result;
}

/**
 * Recomputes every monthly rollup for a store from scratch by re-scanning
 * its completed reservations. Overwrites (not increments) each month's
 * totals, so it's safe to re-run any time — used to backfill history for
 * reservations completed before this tracking existed, and to repair drift.
 */
export async function backfillMonthlySales(storeId: string): Promise<void> {
  const reservations = await getReservations({ storeId });
  const completed = reservations.filter((r) => r.status === 'completed');

  const totals = new Map<string, { year: number; monthIndex: number; revenue: number; orders: number; items: number; storeName: string }>();
  for (const r of completed) {
    const createdAt = new Date(r.createdAt);
    const key = monthKey(createdAt);
    const entry = totals.get(key) ?? {
      year: createdAt.getFullYear(),
      monthIndex: createdAt.getMonth(),
      revenue: 0,
      orders: 0,
      items: 0,
      storeName: r.storeName,
    };
    entry.revenue += r.total;
    entry.orders += 1;
    entry.items += itemCount(r);
    totals.set(key, entry);
  }

  await Promise.all(
    Array.from(totals.entries()).map(([key, entry]) =>
      setDoc(
        doc(db, 'monthlySales', rollupId(storeId, key)),
        {
          storeId,
          storeName: entry.storeName,
          month: key,
          year: entry.year,
          monthIndex: entry.monthIndex,
          totalRevenue: entry.revenue,
          orderCount: entry.orders,
          itemsSold: entry.items,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    )
  );
}
