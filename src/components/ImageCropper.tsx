'use client';

import { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';

interface ImageCropperProps {
  /** Object URL of the freshly picked file. */
  src: string;
  /** Width / height of the crop frame, e.g. 4 / 3 for bag photos. */
  aspect: number;
  title: string;
  onCancel: () => void;
  onSave: (file: File) => void;
}

const FRAME_WIDTH = 360;
const MAX_ZOOM = 4;
const OUTPUT_WIDTH = 1080;
const JPEG_QUALITY = 0.9;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Drag-to-reposition / zoom crop modal, rendering the result to a canvas at
 * the requested aspect ratio. Zoom is a multiplier on the scale that makes the
 * image exactly cover the frame, so zoom >= 1 can never expose empty edges.
 */
export function ImageCropper({ src, aspect, title, onCancel, onSave }: ImageCropperProps) {
  const frameHeight = Math.round(FRAME_WIDTH / aspect);
  const imgRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ pointerX: number; pointerY: number; offsetX: number; offsetY: number } | null>(null);

  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);

  const baseScale = natural ? Math.max(FRAME_WIDTH / natural.w, frameHeight / natural.h) : 1;
  const scale = baseScale * zoom;
  const displayWidth = natural ? natural.w * scale : 0;
  const displayHeight = natural ? natural.h * scale : 0;

  // Clamped here rather than in state so a zoom change can't leave the image
  // parked off-frame — the bounds shrink with it.
  const maxOffsetX = Math.max(0, (displayWidth - FRAME_WIDTH) / 2);
  const maxOffsetY = Math.max(0, (displayHeight - frameHeight) / 2);
  const view = {
    x: clamp(offset.x, -maxOffsetX, maxOffsetX),
    y: clamp(offset.y, -maxOffsetY, maxOffsetY),
  };

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onCancel]);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    // Native listener because React's onWheel is passive — preventDefault
    // there is ignored and the page scrolls behind the modal instead.
    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      setZoom((z) => clamp(z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 1, MAX_ZOOM));
    }
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStart.current = { pointerX: e.clientX, pointerY: e.clientY, offsetX: view.x, offsetY: view.y };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = dragStart.current;
    if (!start) return;
    setOffset({
      x: clamp(start.offsetX + (e.clientX - start.pointerX), -maxOffsetX, maxOffsetX),
      y: clamp(start.offsetY + (e.clientY - start.pointerY), -maxOffsetY, maxOffsetY),
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    dragStart.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function handleSave() {
    const img = imgRef.current;
    if (!img || !natural) return;

    // The frame maps back to this window of the source image.
    const sourceWidth = FRAME_WIDTH / scale;
    const sourceHeight = frameHeight / scale;
    const sourceX = (natural.w - sourceWidth) / 2 - view.x / scale;
    const sourceY = (natural.h - sourceHeight) / 2 - view.y / scale;

    const outputWidth = Math.min(OUTPUT_WIDTH, Math.round(sourceWidth));
    const outputHeight = Math.round(outputWidth / aspect);

    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setSaving(true);
    ctx.drawImage(img, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight);
    canvas.toBlob(
      (blob) => {
        setSaving(false);
        if (blob) onSave(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={onCancel}>
      <div
        className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 shadow-xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <p className="text-xs text-muted">Drag to reposition, scroll or use the slider to zoom.</p>
        </div>

        <div
          ref={frameRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ width: FRAME_WIDTH, height: frameHeight }}
          className="relative cursor-grab touch-none overflow-hidden rounded-xl bg-ink/5 active:cursor-grabbing"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt="Crop preview"
            draggable={false}
            onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            style={{
              width: displayWidth || undefined,
              height: displayHeight || undefined,
              visibility: natural ? 'visible' : 'hidden',
              transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))`,
            }}
            className="pointer-events-none absolute top-1/2 left-1/2 max-w-none select-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <ZoomOut size={16} className="shrink-0 text-muted" />
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            aria-label="Zoom"
            className="w-full accent-brand"
          />
          <ZoomIn size={16} className="shrink-0 text-muted" />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!natural || saving}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save photo'}
          </button>
        </div>
      </div>
    </div>
  );
}
