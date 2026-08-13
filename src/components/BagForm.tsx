'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ImagePlus } from 'lucide-react';
import { BAG_TYPES, BAG_TYPE_LABELS } from '@/types';

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const schema = z.object({
  name: z.string().min(1, 'Bag name is required'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  discountedPrice: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, {
    message: 'Enter a valid discounted price',
  }),
  originalPrice: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, {
    message: 'Enter a valid original price',
  }),
  quantity: z.string().refine((val) => !isNaN(parseInt(val, 10)) && parseInt(val, 10) > 0, {
    message: 'Enter a valid starting quantity',
  }),
  pickupStart: z.string().regex(TIME_REGEX, 'Use 24h format, e.g. 18:00'),
  pickupEnd: z.string().regex(TIME_REGEX, 'Use 24h format, e.g. 21:00'),
  bagType: z.string().min(1, 'Bag type is required'),
});

export type BagFormValues = z.infer<typeof schema>;

interface BagFormProps {
  defaultValues?: Partial<BagFormValues>;
  existingImageUrl?: string;
  submitLabel: string;
  /** Hidden on edit — stock is only adjusted via the +/- stepper on the menu list, matching the mobile app. */
  showQuantity?: boolean;
  onSubmit: (values: BagFormValues, imageFile: File | null) => Promise<void>;
}

export function BagForm({ defaultValues, existingImageUrl, submitLabel, showQuantity = true, onSubmit }: BagFormProps) {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(existingImageUrl ?? null);
  const [rootError, setRootError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isValid, isSubmitting },
  } = useForm<BagFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { pickupStart: '18:00', pickupEnd: '21:00', ...defaultValues },
  });

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  async function handleFormSubmit(values: BagFormValues) {
    setRootError(null);
    try {
      await onSubmit(values, imageFile);
    } catch (err) {
      setRootError(err instanceof Error ? err.message : 'Failed to save listing.');
    }
  }

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className="flex max-w-xl flex-col gap-5">
      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand bg-brand-light p-8 text-center">
        {imagePreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imagePreview} alt="Bag preview" className="h-40 w-full rounded-xl object-cover" />
        ) : (
          <>
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface">
              <ImagePlus size={26} className="text-brand" />
            </div>
            <span className="text-sm font-medium text-brand">Upload bag image</span>
            <span className="text-xs text-muted">PNG or JPG — defaults to a stock photo if skipped</span>
          </>
        )}
        <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
      </label>

      <Field label="Bag Title" error={errors.name?.message}>
        <Controller
          control={control}
          name="name"
          render={({ field }) => <TextInput {...field} placeholder="e.g. Nemah Bag — Baked Goods" />}
        />
      </Field>

      <Field label="Description" error={errors.description?.message}>
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <textarea
              {...field}
              rows={3}
              placeholder="Describe what items could be inside this surplus bag..."
              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand"
            />
          )}
        />
      </Field>

      <div className="flex gap-4">
        <Field label="Offer Price (JOD)" error={errors.discountedPrice?.message} className="flex-1">
          <Controller
            control={control}
            name="discountedPrice"
            render={({ field }) => <TextInput {...field} placeholder="0.00" inputMode="decimal" />}
          />
        </Field>
        <Field label="Original Price (JOD)" error={errors.originalPrice?.message} className="flex-1">
          <Controller
            control={control}
            name="originalPrice"
            render={({ field }) => <TextInput {...field} placeholder="0.00" inputMode="decimal" />}
          />
        </Field>
      </div>

      {showQuantity && (
        <Field label="Starting Quantity" error={errors.quantity?.message}>
          <Controller
            control={control}
            name="quantity"
            render={({ field }) => <TextInput {...field} placeholder="e.g. 5" inputMode="numeric" />}
          />
        </Field>
      )}

      <div className="flex gap-4">
        <Field label="Pickup Start" error={errors.pickupStart?.message} className="flex-1">
          <Controller control={control} name="pickupStart" render={({ field }) => <TextInput {...field} placeholder="18:00" />} />
        </Field>
        <Field label="Pickup End" error={errors.pickupEnd?.message} className="flex-1">
          <Controller control={control} name="pickupEnd" render={({ field }) => <TextInput {...field} placeholder="21:00" />} />
        </Field>
      </div>

      <Controller
        control={control}
        name="bagType"
        render={({ field: { onChange, value } }) => (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">Bag Type / Category</span>
            <div className="flex flex-wrap gap-2">
              {BAG_TYPES.map((type) => (
                <button
                  type="button"
                  key={type}
                  onClick={() => onChange(type)}
                  className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                    value === type ? 'border-brand bg-brand-light text-brand' : 'border-border bg-surface text-muted'
                  }`}
                >
                  {BAG_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
            {errors.bagType && <span className="text-xs text-error">{errors.bagType.message}</span>}
          </div>
        )}
      />

      {rootError && <p className="text-center text-sm text-error">{rootError}</p>}

      <button
        type="submit"
        disabled={!isValid || isSubmitting}
        className="mt-2 rounded-lg bg-brand px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {isSubmitting ? 'Saving…' : submitLabel}
      </button>
    </form>
  );
}

function Field({
  label,
  error,
  className,
  children,
}: {
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ''}`}>
      <span className="text-sm font-medium text-ink">{label}</span>
      {children}
      {error && <span className="text-xs text-error">{error}</span>}
    </div>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand"
    />
  );
}
