'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Pencil, Trash2, Package, Minus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  subscribeToListingsByRestaurant,
  updateListingAvailability,
  adjustListingQuantity,
  deleteListing,
} from '@/services/listings';
import { SurplusBag } from '@/types';

export default function MenuPage() {
  const { user } = useAuth();
  const [bags, setBags] = useState<SurplusBag[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    const unsubscribe = subscribeToListingsByRestaurant(user.id, (data) => {
      setBags(data);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [user?.id]);

  async function toggleAvailability(id: string, currentStatus: boolean, currentQty: number) {
    try {
      await updateListingAvailability(id, !currentStatus, currentQty);
    } catch (err) {
      console.error('Failed to update availability', err);
    }
  }

  async function adjustStock(id: string, delta: number) {
    setBags((prev) =>
      prev.map((b) =>
        b.id === id
          ? { ...b, quantityRemaining: Math.max(0, b.quantityRemaining + delta), isAvailable: Math.max(0, b.quantityRemaining + delta) > 0 }
          : b,
      ),
    );
    try {
      await adjustListingQuantity(id, delta);
    } catch (err) {
      console.error('Failed to adjust stock', err);
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete "${name}"? This can't be undone.`)) return;
    setBags((prev) => prev.filter((b) => b.id !== id));
    try {
      await deleteListing(id);
    } catch (err) {
      console.error('Failed to delete bag', err);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-ink">Menu Management</h1>
        <Link
          href="/menu/new"
          className="flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          <Plus size={16} />
          Add Bag
        </Link>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : bags.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface py-16 text-center">
          <Package size={32} className="text-muted" />
          <p className="font-medium text-ink">No bags yet</p>
          <p className="text-sm text-muted">Add your first surplus bag to start rescuing food.</p>
          <Link href="/menu/new" className="mt-2 text-sm font-semibold text-brand">
            Add your first bag
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-background text-xs uppercase text-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Bag</th>
                <th className="px-5 py-3 font-medium">Price</th>
                <th className="px-5 py-3 font-medium">Stock</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {bags.map((bag) => (
                <tr key={bag.id} className="border-b border-border last:border-0">
                  <td className="flex items-center gap-3 px-5 py-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={bag.imageUrl} alt={bag.name} className="h-12 w-12 rounded-lg object-cover" />
                    <span className="font-medium text-ink">{bag.name}</span>
                  </td>
                  <td className="px-5 py-3">
                    <span className="font-medium text-brand">JOD {bag.discountedPrice.toFixed(2)}</span>{' '}
                    <span className="text-xs text-muted line-through">JOD {bag.originalPrice.toFixed(2)}</span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => adjustStock(bag.id, -1)}
                        disabled={bag.quantityRemaining <= 0}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-border disabled:opacity-40"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="w-6 text-center font-semibold text-ink">{bag.quantityRemaining}</span>
                      <button
                        onClick={() => adjustStock(bag.id, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-border"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <button
                      onClick={() => toggleAvailability(bag.id, bag.isAvailable, bag.quantityRemaining)}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        bag.isAvailable ? 'bg-success/10 text-success' : 'bg-border text-muted'
                      }`}
                    >
                      {bag.isAvailable ? 'In stock' : 'Sold out'}
                    </button>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Link href={`/menu/${bag.id}`} aria-label={`Edit ${bag.name}`}>
                        <Pencil size={16} className="text-brand" />
                      </Link>
                      <button onClick={() => handleDelete(bag.id, bag.name)} aria-label={`Delete ${bag.name}`}>
                        <Trash2 size={16} className="text-error" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
