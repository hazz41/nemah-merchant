import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDoc, getDoc, runTransaction, updateDoc } from 'firebase/firestore';
import { BAG_TYPES, BAG_TYPE_LABELS } from '@/types';
import {
  adjustListingQuantity,
  createListing,
  getListingById,
  updateListing,
  updateListingAvailability,
} from '../listings';

vi.mock('@/lib/firebase', () => ({ db: {} }));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => 'listings-collection'),
  doc: vi.fn((_db, _col, id) => ({ __doc: id })),
  addDoc: vi.fn(),
  getDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  query: vi.fn((...args) => args),
  where: vi.fn((field, op, value) => ({ field, op, value })),
  onSnapshot: vi.fn(),
  serverTimestamp: vi.fn(() => '__serverTimestamp'),
  runTransaction: vi.fn(),
}));

const mockedAddDoc = vi.mocked(addDoc);
const mockedGetDoc = vi.mocked(getDoc);
const mockedUpdateDoc = vi.mocked(updateDoc);
const mockedRunTransaction = vi.mocked(runTransaction);

const FULL_LISTING = {
  title: 'Bakery Surprise Bag',
  description: 'End-of-day pastries',
  originalPrice: 10,
  discountedPrice: 3,
  quantity: 4,
  imageUrl: 'https://example.test/bag.jpg',
  restaurantId: 'store-a',
  isAvailable: true,
  bagType: 'bakery',
  pickupStart: '18:00',
  pickupEnd: '21:00',
};

function listingSnap(id: string, data: Record<string, unknown>) {
  return { id, exists: () => true, data: () => data };
}

/** Runs the callback the service hands to runTransaction against a fake txn. */
function captureTransaction(currentDoc: { exists: () => boolean; data?: () => Record<string, unknown> }) {
  const update = vi.fn();
  mockedRunTransaction.mockImplementation(async (_db, fn) => {
    await (fn as (t: unknown) => Promise<void>)({
      get: vi.fn().mockResolvedValue(currentDoc),
      update,
    });
  });
  return update;
}

beforeEach(() => vi.clearAllMocks());

describe('mapListingDoc (via getListingById)', () => {
  it('maps the Firestore doc onto the SurplusBag shape the UI reads', async () => {
    mockedGetDoc.mockResolvedValueOnce(listingSnap('bag-1', FULL_LISTING) as never);

    await expect(getListingById('bag-1')).resolves.toEqual({
      id: 'bag-1',
      storeId: 'store-a',
      name: 'Bakery Surprise Bag',
      description: 'End-of-day pastries',
      originalPrice: 10,
      discountedPrice: 3,
      discountPercent: 70,
      imageUrl: 'https://example.test/bag.jpg',
      bagType: 'bakery',
      quantityRemaining: 4,
      pickupStart: '18:00',
      pickupEnd: '21:00',
      isAvailable: true,
    });
  });

  it('reports 0% instead of dividing by zero', async () => {
    mockedGetDoc.mockResolvedValueOnce(listingSnap('bag-1', { ...FULL_LISTING, originalPrice: 0 }) as never);
    await expect(getListingById('bag-1')).resolves.toMatchObject({ discountPercent: 0 });
  });

  it('falls back to "meal" for a listing with no bagType, matching the mobile mapper', async () => {
    mockedGetDoc.mockResolvedValueOnce(
      listingSnap('legacy', { title: 'Old', restaurantId: 'store-a', originalPrice: 8, discountedPrice: 2 }) as never,
    );

    await expect(getListingById('legacy')).resolves.toMatchObject({ bagType: 'meal', quantityRemaining: 0 });
  });

  it('throws when the listing is gone', async () => {
    mockedGetDoc.mockResolvedValueOnce({ exists: () => false } as never);
    await expect(getListingById('missing')).rejects.toThrow('Listing missing not found');
  });
});

describe('createListing', () => {
  it('writes the fields the mobile customer app reads back', async () => {
    mockedAddDoc.mockResolvedValueOnce({ id: 'new-bag' } as never);

    await createListing(FULL_LISTING);

    expect(mockedAddDoc.mock.calls[0][1]).toMatchObject({
      title: 'Bakery Surprise Bag',
      // The customer app queries by `restaurantId`, never `storeId`.
      restaurantId: 'store-a',
      quantity: 4,
      isAvailable: true,
      createdAt: '__serverTimestamp',
    });
  });

  it('omits optional fields rather than writing undefined', async () => {
    mockedAddDoc.mockResolvedValueOnce({ id: 'new-bag' } as never);

    await createListing({
      title: 'Plain',
      description: '',
      originalPrice: 5,
      discountedPrice: 2,
      quantity: 1,
      imageUrl: '',
      restaurantId: 'store-a',
      isAvailable: true,
    });

    const written = mockedAddDoc.mock.calls[0][1] as Record<string, unknown>;
    expect('bagType' in written).toBe(false);
    expect('pickupStart' in written).toBe(false);
  });
});

describe('updateListing', () => {
  it('sends only the changed fields', async () => {
    await updateListing('bag-1', { discountedPrice: 2.5 });

    expect(mockedUpdateDoc).toHaveBeenCalledWith({ __doc: 'bag-1' }, { discountedPrice: 2.5 });
  });
});

describe('updateListingAvailability', () => {
  it('bumps stock to 1 when re-listing a sold-out bag', async () => {
    await updateListingAvailability('bag-1', true, 0);
    expect(mockedUpdateDoc).toHaveBeenCalledWith({ __doc: 'bag-1' }, { isAvailable: true, quantity: 1 });
  });

  it('leaves stock alone otherwise', async () => {
    await updateListingAvailability('bag-1', true, 3);
    expect(mockedUpdateDoc).toHaveBeenCalledWith({ __doc: 'bag-1' }, { isAvailable: true });
  });

  it('hides a bag without inventing stock', async () => {
    await updateListingAvailability('bag-1', false, 0);
    expect(mockedUpdateDoc).toHaveBeenCalledWith({ __doc: 'bag-1' }, { isAvailable: false });
  });
});

describe('adjustListingQuantity', () => {
  it('reads and writes inside one transaction', async () => {
    const update = captureTransaction({ exists: () => true, data: () => ({ quantity: 5 }) });

    await adjustListingQuantity('bag-1', -2);

    expect(mockedRunTransaction).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({ __doc: 'bag-1' }, { quantity: 3, isAvailable: true });
  });

  it('clamps to zero and marks the bag unavailable', async () => {
    const update = captureTransaction({ exists: () => true, data: () => ({ quantity: 1 }) });

    await adjustListingQuantity('bag-1', -5);

    expect(update).toHaveBeenCalledWith({ __doc: 'bag-1' }, { quantity: 0, isAvailable: false });
  });

  it('re-lists a bag when stock is added back', async () => {
    const update = captureTransaction({ exists: () => true, data: () => ({ quantity: 0 }) });

    await adjustListingQuantity('bag-1', 3);

    expect(update).toHaveBeenCalledWith({ __doc: 'bag-1' }, { quantity: 3, isAvailable: true });
  });

  it('treats a missing quantity field as zero', async () => {
    const update = captureTransaction({ exists: () => true, data: () => ({}) });

    await adjustListingQuantity('bag-1', 2);

    expect(update).toHaveBeenCalledWith({ __doc: 'bag-1' }, { quantity: 2, isAvailable: true });
  });

  it('throws rather than silently no-oping on a deleted listing', async () => {
    captureTransaction({ exists: () => false });

    await expect(adjustListingQuantity('bag-1', -1)).rejects.toThrow('Listing not found');
  });
});

describe('bag-type taxonomy', () => {
  // The two apps used to have completely disjoint vocabularies for this one
  // Firestore field, so a bag published here matched no filter in the app
  // customers actually browse.
  const MOBILE_BAG_TYPES = ['burger', 'meal', 'bakery', 'groceries', 'desserts', 'drinks'];

  it('is exactly the mobile app’s category id list, in the same order', () => {
    expect(BAG_TYPES).toEqual(MOBILE_BAG_TYPES);
  });

  it('gives every id a display label, so the UI never shows a raw storage key', () => {
    expect(Object.keys(BAG_TYPE_LABELS).sort()).toEqual([...BAG_TYPES].sort());
    for (const type of BAG_TYPES) {
      expect(BAG_TYPE_LABELS[type]).toBeTruthy();
      expect(BAG_TYPE_LABELS[type]).not.toBe(type);
    }
  });

  it('carries no leftovers from the old web-only taxonomy', () => {
    for (const retired of ['Meals', 'Baked Goods', 'Mixed']) {
      expect(BAG_TYPES).not.toContain(retired);
    }
  });
});
