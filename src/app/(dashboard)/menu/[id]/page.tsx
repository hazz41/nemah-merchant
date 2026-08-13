'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { BagForm, BagFormValues } from '@/components/BagForm';
import { getListingById, updateListing } from '@/services/listings';
import { uploadListingImage } from '@/services/storage';
import { SurplusBag } from '@/types';

export default function EditBagPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [bag, setBag] = useState<SurplusBag | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    getListingById(id)
      .then(setBag)
      .catch(() => setNotFound(true));
  }, [id]);

  async function handleSubmit(values: BagFormValues, imageFile: File | null) {
    if (!user) return;

    const updates: Parameters<typeof updateListing>[1] = {
      title: values.name,
      description: values.description,
      originalPrice: parseFloat(values.originalPrice),
      discountedPrice: parseFloat(values.discountedPrice),
      bagType: values.bagType,
      pickupStart: values.pickupStart,
      pickupEnd: values.pickupEnd,
    };

    if (imageFile) {
      updates.imageUrl = await uploadListingImage(imageFile, user.id);
    }

    await updateListing(id, updates);
    router.push('/menu');
  }

  if (notFound) {
    return <p className="text-sm text-error">This bag couldn&apos;t be found.</p>;
  }

  if (!bag) {
    return <p className="text-sm text-muted">Loading…</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink">Edit Surplus Bag</h1>
      <BagForm
        submitLabel="Save Changes"
        existingImageUrl={bag.imageUrl}
        showQuantity={false}
        defaultValues={{
          name: bag.name,
          description: bag.description,
          discountedPrice: bag.discountedPrice.toString(),
          originalPrice: bag.originalPrice.toString(),
          quantity: bag.quantityRemaining.toString(),
          pickupStart: bag.pickupStart,
          pickupEnd: bag.pickupEnd,
          bagType: bag.bagType,
        }}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
