import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDoc, getDocs, updateDoc, where } from 'firebase/firestore';
import { cancelReservation, getReservationById, getReservations, updateReservationStatus } from '../reservations';
import { adjustListingQuantity } from '../listings';
import { recordCompletedReservation } from '../monthlySales';

vi.mock('@/lib/firebase', () => ({ db: {} }));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => 'reservations-collection'),
  doc: vi.fn((_db, _col, id) => ({ __doc: id })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  updateDoc: vi.fn(),
  query: vi.fn((...args) => args),
  where: vi.fn((field, op, value) => ({ field, op, value })),
}));

vi.mock('../monthlySales', () => ({ recordCompletedReservation: vi.fn() }));
vi.mock('../listings', () => ({ adjustListingQuantity: vi.fn() }));

const mockedGetDoc = vi.mocked(getDoc);
const mockedGetDocs = vi.mocked(getDocs);
const mockedUpdateDoc = vi.mocked(updateDoc);
const mockedWhere = vi.mocked(where);
const mockedRecord = vi.mocked(recordCompletedReservation);
const mockedAdjust = vi.mocked(adjustListingQuantity);

const RAW = {
  customerId: 'cust-1',
  customerName: 'Sami',
  storeId: 'store-a',
  storeName: 'Test Store',
  items: [{ bagId: 'bag-1', name: 'Bakery Bag', quantity: 2, price: 3 }],
  status: 'placed',
  total: 6,
  savedAmount: 14,
  pickupCode: 'NMH-1234',
  pickupWindow: '18:00 - 21:00',
  createdAt: '2026-08-12T10:00:00.000Z',
};

function reservationSnap(id: string, data: Record<string, unknown> = RAW) {
  return { id, exists: () => true, data: () => data };
}

beforeEach(() => vi.clearAllMocks());

describe('getReservations', () => {
  it('scopes to the merchant’s own store', async () => {
    mockedGetDocs.mockResolvedValueOnce({ docs: [reservationSnap('res-1')] } as never);

    await getReservations({ storeId: 'store-a' });

    expect(mockedWhere).toHaveBeenCalledWith('storeId', '==', 'store-a');
  });

  it('maps a Firestore Timestamp createdAt to an ISO string', async () => {
    const asTimestamp = { toDate: () => new Date('2026-08-12T10:00:00.000Z') };
    mockedGetDocs.mockResolvedValueOnce({
      docs: [reservationSnap('res-1', { ...RAW, createdAt: asTimestamp })],
    } as never);

    const [res] = await getReservations({ storeId: 'store-a' });

    expect(res.createdAt).toBe('2026-08-12T10:00:00.000Z');
  });

  it('passes through a createdAt already stored as a string', async () => {
    mockedGetDocs.mockResolvedValueOnce({ docs: [reservationSnap('res-1')] } as never);

    const [res] = await getReservations({ storeId: 'store-a' });

    expect(res.createdAt).toBe('2026-08-12T10:00:00.000Z');
  });

  it('defaults a missing savedAmount to zero', async () => {
    const withoutSaved: Record<string, unknown> = { ...RAW };
    delete withoutSaved.savedAmount;
    mockedGetDocs.mockResolvedValueOnce({ docs: [reservationSnap('res-1', withoutSaved)] } as never);

    const [res] = await getReservations({ storeId: 'store-a' });

    expect(res.savedAmount).toBe(0);
  });

  it('carries the denormalised customer name through untouched', async () => {
    mockedGetDocs.mockResolvedValueOnce({ docs: [reservationSnap('res-1')] } as never);

    const [res] = await getReservations({ storeId: 'store-a' });

    expect(res.customerName).toBe('Sami');
    expect(res.pickupCode).toBe('NMH-1234');
    expect(res.items).toHaveLength(1);
  });
});

describe('getReservationById', () => {
  it('throws when the reservation is gone', async () => {
    mockedGetDoc.mockResolvedValueOnce({ exists: () => false } as never);

    await expect(getReservationById('nope')).rejects.toThrow('Reservation nope not found');
  });
});

describe('updateReservationStatus', () => {
  /** The service reads before and after the write. */
  function currentlyIs(status: string, overrides: Record<string, unknown> = {}) {
    mockedGetDoc.mockResolvedValue(reservationSnap('res-1', { ...RAW, status, ...overrides }) as never);
  }

  it('rolls a completed reservation into monthly sales exactly once', async () => {
    currentlyIs('placed');

    await updateReservationStatus('res-1', 'completed');

    expect(mockedUpdateDoc).toHaveBeenCalledWith({ __doc: 'res-1' }, { status: 'completed' });
    expect(mockedRecord).toHaveBeenCalledTimes(1);
    expect(mockedRecord).toHaveBeenCalledWith(expect.objectContaining({ id: 'res-1' }));
  });

  it('does not touch monthly sales on any non-completed transition', async () => {
    for (const status of ['preparing', 'ready', 'cancelled'] as const) {
      currentlyIs('placed');
      await updateReservationStatus('res-1', status);
    }

    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it('records revenue off the stored reservation, not the caller’s copy', async () => {
    // The rollup must reflect what Firestore actually holds, so a stale client
    // total can never inflate the figure the admin bills against.
    currentlyIs('placed', { total: 12 });

    await updateReservationStatus('res-1', 'completed');

    expect(mockedRecord).toHaveBeenCalledWith(expect.objectContaining({ total: 12 }));
  });

  it('records revenue only once when the same reservation is completed twice', async () => {
    currentlyIs('placed');
    await updateReservationStatus('res-1', 'completed');

    currentlyIs('completed');
    mockedUpdateDoc.mockClear();
    await updateReservationStatus('res-1', 'completed');

    expect(mockedRecord).toHaveBeenCalledTimes(1);
    // The redundant status write is skipped too.
    expect(mockedUpdateDoc).not.toHaveBeenCalled();
  });

  it('does not restock on a bare cancelled write — that is cancelReservation’s job', async () => {
    currentlyIs('placed');

    await updateReservationStatus('res-1', 'cancelled');

    expect(mockedAdjust).not.toHaveBeenCalled();
  });
});

describe('cancelReservation', () => {
  it('returns every reserved unit to its listing', async () => {
    // A merchant rejecting an order used to leave the stock stranded — a
    // one-unit bag rejected once stayed sold out forever.
    mockedGetDoc.mockResolvedValue(
      reservationSnap('res-1', {
        ...RAW,
        items: [
          { bagId: 'bag-1', name: 'A', quantity: 2, price: 3 },
          { bagId: 'bag-2', name: 'B', quantity: 1, price: 4 },
        ],
      }) as never,
    );

    await cancelReservation('res-1');

    expect(mockedAdjust).toHaveBeenCalledWith('bag-1', 2);
    expect(mockedAdjust).toHaveBeenCalledWith('bag-2', 1);
  });

  it('marks the reservation cancelled', async () => {
    mockedGetDoc.mockResolvedValue(reservationSnap('res-1') as never);

    const result = await cancelReservation('res-1');

    expect(mockedUpdateDoc).toHaveBeenCalledWith({ __doc: 'res-1' }, { status: 'cancelled' });
    expect(result.status).toBe('cancelled');
  });

  it('never records revenue for a rejected order', async () => {
    mockedGetDoc.mockResolvedValue(reservationSnap('res-1') as never);

    await cancelReservation('res-1');

    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it('still cancels when a restock write fails', async () => {
    mockedGetDoc.mockResolvedValue(reservationSnap('res-1') as never);
    mockedAdjust.mockRejectedValueOnce(new Error('offline'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(cancelReservation('res-1')).resolves.toMatchObject({ status: 'cancelled' });
  });
});
