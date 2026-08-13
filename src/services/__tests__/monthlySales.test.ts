import { beforeEach, describe, expect, it, vi } from 'vitest';
import { doc, getDocs, increment, setDoc } from 'firebase/firestore';
import { Reservation } from '@/types';
import { backfillMonthlySales, getMonthlySales, recordCompletedReservation } from '../monthlySales';
import { getReservations } from '../reservations';

vi.mock('@/lib/firebase', () => ({ db: {} }));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => 'monthlySales-collection'),
  doc: vi.fn((_db, _col, id) => ({ __doc: id })),
  getDocs: vi.fn(),
  setDoc: vi.fn(),
  query: vi.fn((...args) => args),
  where: vi.fn((field, op, value) => ({ field, op, value })),
  serverTimestamp: vi.fn(() => '__serverTimestamp'),
  increment: vi.fn((n) => ({ __increment: n })),
}));

vi.mock('../reservations', () => ({ getReservations: vi.fn() }));

const mockedDoc = vi.mocked(doc);
const mockedGetDocs = vi.mocked(getDocs);
const mockedSetDoc = vi.mocked(setDoc);
const mockedIncrement = vi.mocked(increment);
const mockedGetReservations = vi.mocked(getReservations);

function reservation(overrides: Partial<Reservation> = {}): Reservation {
  return {
    id: 'res-1',
    customerId: 'cust-1',
    storeId: 'store-a',
    storeName: 'Test Store',
    items: [{ bagId: 'bag-1', name: 'Bakery Bag', quantity: 2, price: 3 }],
    status: 'completed',
    total: 6,
    createdAt: '2026-08-12T10:00:00.000Z',
    pickupCode: 'NMH-1234',
    ...overrides,
  };
}

function salesDoc(data: Record<string, unknown>) {
  return { id: `${data.storeId}_${data.month}`, data: () => data };
}

beforeEach(() => vi.clearAllMocks());

describe('recordCompletedReservation', () => {
  it('writes to the {storeId}_{YYYY-MM} rollup doc the admin app reads', async () => {
    await recordCompletedReservation(reservation());

    // fees-admin derives the same id independently — they must agree exactly.
    expect(mockedDoc).toHaveBeenCalledWith({}, 'monthlySales', 'store-a_2026-08');
  });

  it('increments revenue, order count and items sold together', async () => {
    await recordCompletedReservation(
      reservation({ total: 9, items: [
        { bagId: 'bag-1', name: 'A', quantity: 2, price: 3 },
        { bagId: 'bag-2', name: 'B', quantity: 1, price: 3 },
      ] }),
    );

    const written = mockedSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(written.totalRevenue).toEqual({ __increment: 9 });
    expect(written.orderCount).toEqual({ __increment: 1 });
    // itemsSold counts units, not line items.
    expect(written.itemsSold).toEqual({ __increment: 3 });
    expect(mockedIncrement).toHaveBeenCalledWith(9);
  });

  it('merges so a repeat write cannot wipe the fee-collection fields the admin owns', async () => {
    await recordCompletedReservation(reservation());

    expect(mockedSetDoc.mock.calls[0][2]).toEqual({ merge: true });
  });

  it('denormalises month, year and monthIndex for the admin charts', async () => {
    await recordCompletedReservation(reservation({ createdAt: '2026-01-05T09:00:00.000Z' }));

    expect(mockedSetDoc.mock.calls[0][1]).toMatchObject({
      month: '2026-01',
      year: 2026,
      monthIndex: 0,
      storeId: 'store-a',
      storeName: 'Test Store',
    });
  });

  it('attributes revenue to the month the order was PLACED, not completed', async () => {
    // A reservation placed on the last day of a month but picked up the next
    // day still lands in the placing month's rollup. Built in local time
    // because the service derives the key with local-clock getters.
    await recordCompletedReservation(reservation({ createdAt: new Date(2026, 0, 31, 22, 0).toISOString() }));

    expect(mockedDoc).toHaveBeenCalledWith({}, 'monthlySales', 'store-a_2026-01');
  });

  it('derives the month key in Jordan time, whatever the device clock says', async () => {
    // 23:30 UTC on 31 Jan is 02:30 on 1 Feb in Amman (UTC+3), so it books to
    // February — and would do so from a device set to any timezone. This used
    // to follow the local clock, which put the same sale in different months
    // depending on who completed it.
    await recordCompletedReservation(reservation({ createdAt: '2026-01-31T23:30:00.000Z' }));

    expect(mockedDoc).toHaveBeenCalledWith({}, 'monthlySales', 'store-a_2026-02');
    expect(mockedDoc).not.toHaveBeenCalledWith({}, 'monthlySales', 'store-a_2026-01');
  });

  it('keeps a late-evening sale in the month it was placed', async () => {
    // 18:00 UTC is 21:00 the same day in Amman — still January.
    await recordCompletedReservation(reservation({ createdAt: '2026-01-31T18:00:00.000Z' }));

    expect(mockedDoc).toHaveBeenCalledWith({}, 'monthlySales', 'store-a_2026-01');
  });

  it('records a zero-total reservation without skipping the order count', async () => {
    await recordCompletedReservation(reservation({ total: 0 }));

    const written = mockedSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(written.totalRevenue).toEqual({ __increment: 0 });
    expect(written.orderCount).toEqual({ __increment: 1 });
  });
});

describe('getMonthlySales', () => {
  it('returns a contiguous trailing window, oldest first', async () => {
    mockedGetDocs.mockResolvedValueOnce({ docs: [] } as never);
    vi.setSystemTime(new Date(2026, 7, 12));

    const sales = await getMonthlySales('store-a', 6);

    expect(sales).toHaveLength(6);
    expect(sales.map((s) => s.month)).toEqual([
      '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08',
    ]);
    vi.useRealTimers();
  });

  it('fills months with no rollup doc as zeroes rather than gaps', async () => {
    vi.setSystemTime(new Date(2026, 7, 12));
    mockedGetDocs.mockResolvedValueOnce({
      docs: [salesDoc({ storeId: 'store-a', storeName: 'Test Store', month: '2026-08', year: 2026, monthIndex: 7, totalRevenue: 42, orderCount: 7, itemsSold: 11 })],
    } as never);

    const sales = await getMonthlySales('store-a', 3);

    expect(sales.map((s) => s.totalRevenue)).toEqual([0, 0, 42]);
    expect(sales.map((s) => s.orderCount)).toEqual([0, 0, 7]);
    vi.useRealTimers();
  });

  it('rolls the window back across a year boundary', async () => {
    vi.setSystemTime(new Date(2026, 0, 15));
    mockedGetDocs.mockResolvedValueOnce({ docs: [] } as never);

    const sales = await getMonthlySales('store-a', 3);

    expect(sales.map((s) => s.month)).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(sales[0].year).toBe(2025);
    vi.useRealTimers();
  });

  it('defaults missing numeric fields on a partial rollup doc to zero', async () => {
    vi.setSystemTime(new Date(2026, 7, 12));
    mockedGetDocs.mockResolvedValueOnce({
      docs: [salesDoc({ storeId: 'store-a', storeName: 'S', month: '2026-08', year: 2026, monthIndex: 7 })],
    } as never);

    const sales = await getMonthlySales('store-a', 1);

    expect(sales[0]).toMatchObject({ totalRevenue: 0, orderCount: 0, itemsSold: 0 });
    vi.useRealTimers();
  });
});

describe('backfillMonthlySales', () => {
  it('recomputes totals from completed reservations only', async () => {
    mockedGetReservations.mockResolvedValueOnce([
      reservation({ id: 'a', status: 'completed', total: 5, createdAt: '2026-08-01T10:00:00.000Z' }),
      reservation({ id: 'b', status: 'completed', total: 7, createdAt: '2026-08-09T10:00:00.000Z' }),
      reservation({ id: 'c', status: 'cancelled', total: 99, createdAt: '2026-08-10T10:00:00.000Z' }),
      reservation({ id: 'd', status: 'placed', total: 50, createdAt: '2026-08-11T10:00:00.000Z' }),
    ]);

    await backfillMonthlySales('store-a');

    expect(mockedSetDoc).toHaveBeenCalledTimes(1);
    expect(mockedSetDoc.mock.calls[0][1]).toMatchObject({
      month: '2026-08',
      totalRevenue: 12,
      orderCount: 2,
      itemsSold: 4,
    });
  });

  it('writes absolute totals, not increments, so re-running is safe', async () => {
    mockedGetReservations.mockResolvedValueOnce([reservation({ total: 5 })]);

    await backfillMonthlySales('store-a');

    const written = mockedSetDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(written.totalRevenue).toBe(5);
    expect(mockedIncrement).not.toHaveBeenCalled();
  });

  it('splits reservations across the months they were placed in', async () => {
    mockedGetReservations.mockResolvedValueOnce([
      reservation({ id: 'a', total: 5, createdAt: '2026-07-20T10:00:00.000Z' }),
      reservation({ id: 'b', total: 8, createdAt: '2026-08-02T10:00:00.000Z' }),
    ]);

    await backfillMonthlySales('store-a');

    const ids = mockedDoc.mock.calls.map((c) => c[2]);
    expect(ids).toContain('store-a_2026-07');
    expect(ids).toContain('store-a_2026-08');
    expect(mockedSetDoc).toHaveBeenCalledTimes(2);
  });

  it('writes nothing when a store has no completed reservations', async () => {
    mockedGetReservations.mockResolvedValueOnce([reservation({ status: 'placed' })]);

    await backfillMonthlySales('store-a');

    expect(mockedSetDoc).not.toHaveBeenCalled();
  });

  it('preserves the admin fee fields by merging', async () => {
    mockedGetReservations.mockResolvedValueOnce([reservation()]);

    await backfillMonthlySales('store-a');

    expect(mockedSetDoc.mock.calls[0][2]).toEqual({ merge: true });
  });
});
