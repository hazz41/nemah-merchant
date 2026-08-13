// ─── User & Auth ────────────────────────────────────────────────────────────

export type UserRole = 'customer' | 'kitchen';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  createdAt?: string;
}

// ─── Store (formerly Kitchen) ────────────────────────────────────────────────

export type StoreCategory = 'Bakery' | 'Food' | 'Sweets' | 'All';
export const STORE_CATEGORIES: StoreCategory[] = ['Bakery', 'Food', 'Sweets'];

export interface Store {
  id: string;
  name: string;
  logoUrl: string;
  coverImageUrl: string;
  rating: number;
  reviewCount: number;
  category: StoreCategory;
  cuisineTags: string[];
  distanceKm?: number;
  pickupWindow: string; // e.g. "18:00 - 21:00"
  isOpen: boolean;
  latitude?: number;
  longitude?: number;
  geohash?: string;
  addressLine?: string;
  city?: string;
}

// ─── Surplus Bag (formerly Product) ──────────────────────────────────────────

export type BagType = 'Meals' | 'Baked Goods' | 'Groceries' | 'Desserts' | 'Mixed';
export const BAG_TYPES: BagType[] = ['Meals', 'Baked Goods', 'Groceries', 'Desserts', 'Mixed'];

export interface SurplusBag {
  id: string;
  storeId: string;
  name: string;
  description: string;
  originalPrice: number;
  discountedPrice: number;
  discountPercent: number;
  imageUrl: string;
  bagType: BagType;
  quantityRemaining: number;
  pickupStart: string;
  pickupEnd: string;
  isAvailable: boolean;
}

export interface Listing {
  id: string;
  title: string;
  description: string;
  originalPrice: number;
  discountedPrice: number;
  quantity: number;
  imageUrl: string;
  restaurantId: string;
  createdAt: string;
  isAvailable: boolean;
  bagType?: string;
  pickupStart?: string;
  pickupEnd?: string;
}

export interface CreateListingPayload {
  title: string;
  description: string;
  originalPrice: number;
  discountedPrice: number;
  quantity: number;
  imageUrl: string;
  restaurantId: string;
  isAvailable: boolean;
  bagType?: string;
  pickupStart?: string;
  pickupEnd?: string;
}

// ─── Reservation (formerly Order) ────────────────────────────────────────────

export type ReservationStatus = 'placed' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type OrderStatus = ReservationStatus;

export interface ReservationItem {
  bagId: string;
  productId?: string;
  name: string;
  quantity: number;
  price: number;
  originalPrice?: number;
}

export interface Reservation {
  id: string;
  customerId: string;
  customerName?: string;
  storeId: string;
  storeName: string;
  items: ReservationItem[];
  status: ReservationStatus;
  total: number;
  savedAmount?: number;
  createdAt: string;
  pickupCode: string;
  pickupWindow?: string;
  notes?: string;
}

export type Order = Reservation;
export type OrderItem = ReservationItem;

// ─── Monthly Sales ────────────────────────────────────────────────────────────
// Per-store revenue rollup, one doc per store per calendar month. Maintained
// incrementally as reservations complete rather than recomputed from the full
// reservation history on every page load.

export interface MonthlySales {
  storeId: string;
  storeName: string;
  month: string; // "YYYY-MM"
  year: number;
  monthIndex: number; // 0-11
  totalRevenue: number;
  orderCount: number;
  itemsSold: number;
  updatedAt?: string;
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface AuthResult {
  user: User;
  token: string;
}
