import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Store, StoreCategory } from '@/types';

/**
 * Fetches a single store profile by ID.
 */
export async function getStoreById(id: string): Promise<Store> {
  const docRef = doc(db, 'users', id);
  const docSnap = await getDoc(docRef);

  if (!docSnap.exists()) {
    throw new Error(`Store ${id} not found`);
  }

  const data = docSnap.data();

  if (data.role !== 'kitchen') {
    throw new Error('Requested user is not a merchant');
  }

  return {
    id: docSnap.id,
    name: data.name || 'Partner Store',
    logoUrl: data.avatarUrl || 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=80&h=80&fit=crop',
    coverImageUrl: data.coverImageUrl || 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800&h=400&fit=crop',
    rating: data.rating || 0,
    reviewCount: data.reviewCount || 0,
    category: (data.category || 'Food') as StoreCategory,
    cuisineTags: data.cuisineTags || ['Local', 'Fresh'],
    pickupWindow: data.pickupWindow || '19:00 - 22:00',
    isOpen: data.isOpen !== undefined ? data.isOpen : true,
    latitude: data.latitude,
    longitude: data.longitude,
    geohash: data.geohash,
    addressLine: data.addressLine,
    city: data.city,
  } as Store;
}

/**
 * Updates whether a merchant is currently accepting reservations. Writes
 * directly to the same "isOpen" field the customer-facing app reads.
 */
export async function updateStoreOpenStatus(storeId: string, isOpen: boolean): Promise<void> {
  const docRef = doc(db, 'users', storeId);
  await updateDoc(docRef, { isOpen });
}

/**
 * Updates the merchant's business type (Bakery, Food, Sweets).
 */
export async function updateStoreCategory(storeId: string, category: StoreCategory): Promise<void> {
  const docRef = doc(db, 'users', storeId);
  await updateDoc(docRef, { category });
}

/**
 * Updates the merchant's profile picture. Writes to the same "avatarUrl"
 * field the mobile app and customer-facing store cards read (see
 * getStoreById's `logoUrl` mapping above).
 */
export async function updateStoreAvatar(storeId: string, avatarUrl: string): Promise<void> {
  const docRef = doc(db, 'users', storeId);
  await updateDoc(docRef, { avatarUrl });
}
