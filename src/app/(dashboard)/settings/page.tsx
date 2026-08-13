'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Store, Settings as SettingsIcon, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getStoreById, updateStoreOpenStatus, updateStoreCategory } from '@/services/stores';
import { STORE_CATEGORIES, StoreCategory } from '@/types';

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();

  const { data: store } = useQuery({
    queryKey: ['store', user?.id],
    queryFn: () => getStoreById(user!.id),
    enabled: !!user?.id,
  });

  // Optimistic override while a toggle is in flight; null means "trust the server value".
  const [pendingOpen, setPendingOpen] = useState<boolean | null>(null);
  const isOpen = pendingOpen ?? store?.isOpen ?? true;

  const [category, setCategory] = useState<StoreCategory | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);

  // Store data loads asynchronously, so seed local selection once it arrives.
  useEffect(() => {
    if (store?.category && category === null) {
      setCategory(store.category);
    }
  }, [store?.category, category]);

  async function handleToggleOpen() {
    const next = !isOpen;
    setPendingOpen(next);
    if (!user?.id) return;
    try {
      await updateStoreOpenStatus(user.id, next);
    } catch (err) {
      console.error('Failed to update open status', err);
      setPendingOpen(null);
    }
  }

  async function handleSelectCategory(next: StoreCategory) {
    if (!user?.id || next === category) return;
    const previous = category;
    setCategory(next);
    setSavingCategory(true);
    try {
      await updateStoreCategory(user.id, next);
      await queryClient.invalidateQueries({ queryKey: ['store', user.id] });
    } catch (err) {
      console.error('Failed to update restaurant type', err);
      setCategory(previous);
    } finally {
      setSavingCategory(false);
    }
  }

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink">Settings</h1>

      <div className="flex items-center gap-4 border-b border-border pb-6">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-light text-xl font-semibold text-brand">
          {(user?.name ?? 'K').charAt(0).toUpperCase()}
        </div>
        <div>
          <p className="font-semibold text-ink">{user?.name ?? 'Kitchen Partner'}</p>
          <p className="text-sm text-muted">{user?.email}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="px-1 text-xs font-medium uppercase tracking-wide text-muted">Operations</span>
        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex items-center gap-3 px-5 py-4">
            <Store size={18} className="text-brand" />
            <span className="flex-1 text-sm text-ink">Accepting orders</span>
            <button
              onClick={handleToggleOpen}
              className={`relative h-6 w-11 rounded-full transition-colors ${isOpen ? 'bg-brand' : 'bg-border'}`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                  isOpen ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <div className="border-t border-border" />
          <div className="flex items-center gap-3 px-5 py-4">
            <SettingsIcon size={18} className="text-brand" />
            <span className="flex-1 text-sm text-ink">Business hours</span>
            <span className="text-xs text-muted">Coming soon</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="px-1 text-xs font-medium uppercase tracking-wide text-muted">Restaurant type</span>
        <div className="flex flex-wrap gap-2 rounded-2xl border border-border bg-surface px-5 py-4">
          {STORE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => handleSelectCategory(cat)}
              disabled={savingCategory}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
                category === cat
                  ? 'border-brand bg-brand-light text-brand'
                  : 'border-border bg-surface text-muted'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        <button
          onClick={() => signOut()}
          className="flex w-full items-center gap-3 px-5 py-4 text-sm font-medium text-error"
        >
          <LogOut size={18} />
          Log out
        </button>
      </div>
    </div>
  );
}
