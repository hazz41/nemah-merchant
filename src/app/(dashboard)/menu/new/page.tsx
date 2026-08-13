'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { BagForm, BagFormValues } from '@/components/BagForm';
import { createListing } from '@/services/listings';
import { uploadListingImage } from '@/services/storage';

const DEFAULT_IMAGE_URL = 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=600&h=400&fit=crop';

export default function NewBagPage() {
  const router = useRouter();
  const { user } = useAuth();

  async function handleSubmit(values: BagFormValues, imageFile: File | null) {
    if (!user) return;

    let imageUrl = DEFAULT_IMAGE_URL;
    if (imageFile) {
      imageUrl = await uploadListingImage(imageFile, user.id);
    }

    await createListing({
      title: values.name,
      description: values.description,
      originalPrice: parseFloat(values.originalPrice),
      discountedPrice: parseFloat(values.discountedPrice),
      quantity: parseInt(values.quantity, 10),
      imageUrl,
      restaurantId: user.id,
      isAvailable: true,
      bagType: values.bagType,
      pickupStart: values.pickupStart,
      pickupEnd: values.pickupEnd,
    });

    router.push('/menu');
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink">Add Surplus Bag</h1>
      <BagForm submitLabel="Publish Surplus Bag" onSubmit={handleSubmit} />
    </div>
  );
}
