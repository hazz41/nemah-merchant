'use client';

import { useCallback, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ImagePlus } from 'lucide-react';
import { BAG_TYPES, BAG_TYPE_LABELS } from '@/types';
import { TimeSelect } from './TimeSelect';
import { ImageCropper } from './ImageCropper';

const BAG_IMAGE_ASPECT = 4 / 3;

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const schema = z.object({
  name: z.string().min(1, 'Bag name is required'),
  description: z.string(),
  discountedPrice: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, {
    message: 'Enter a valid discounted price',
  }),
  originalPrice: z.string().refine((val) => !isNaN(parseFloat(val)) && parseFloat(val) > 0, {
    message: 'Enter a valid original price',
  }),
  quantity: z.string().refine((val) => !isNaN(parseInt(val, 10)) && parseInt(val, 10) > 0, {
    message: 'Enter a valid starting quantity',
  }),
  pickupStart: z.string().regex(TIME_REGEX, 'Select a pickup start time'),
  pickupEnd: z.string().regex(TIME_REGEX, 'Select a pickup end time'),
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
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [rootError, setRootError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isValid, isSubmitting },
  } = useForm<BagFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    // description is optional, so it needs an empty default — without one the
    // field is undefined until touched, which fails the schema's string check.
    defaultValues: { description: '', pickupStart: '18:00', pickupEnd: '21:00', ...defaultValues },
  });

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Clearing it lets the same file be re-picked, which otherwise fires no change event.
    e.target.value = '';
    if (!file) return;
    setCropSource(URL.createObjectURL(file));
  }

  const closeCropper = useCallback(() => {
    setCropSource((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
  }, []);

  function handleCropSave(cropped: File) {
    setImageFile(cropped);
    setImagePreview((previous) => {
      // Only blob: URLs are ours to release — existingImageUrl is a remote one.
      if (previous?.startsWith('blob:')) URL.revokeObjectURL(previous);
      return URL.createObjectURL(cropped);
    });
    closeCropper();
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
    <>
      <form onSubmit={handleSubmit(handleFormSubmit)} className="flex max-w-xl flex-col gap-5">
        {/* 4:3 — the ratio the customer app's listing cards render at, so this
            preview shows the exact crop shoppers will see. */}
        <label className="group relative flex aspect-[4/3] w-full max-w-sm cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed border-brand bg-brand-light p-6 text-center">
          {imagePreview ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imagePreview} alt="Bag preview" className="absolute inset-0 h-full w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                Change photo
              </span>
            </>
          ) : (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface">
                <ImagePlus size={26} className="text-brand" />
              </div>
              <span className="text-sm font-medium text-brand">Upload bag image</span>
              <span className="text-xs text-muted">PNG or JPG — you&apos;ll crop it to 4:3 next</span>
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

        <Field label="Description (optional)" error={errors.description?.message}>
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
            <Controller
              control={control}
              name="pickupStart"
              render={({ field }) => <TimeSelect value={field.value} onChange={field.onChange} />}
            />
          </Field>
          <Field label="Pickup End" error={errors.pickupEnd?.message} className="flex-1">
            <Controller
              control={control}
              name="pickupEnd"
              render={({ field }) => <TimeSelect value={field.value} onChange={field.onChange} />}
            />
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

      {cropSource && (
        <ImageCropper
          src={cropSource}
          aspect={BAG_IMAGE_ASPECT}
          title="Crop bag photo"
          onCancel={closeCropper}
          onSave={handleCropSave}
        />
      )}
    </>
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
