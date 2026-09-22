import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '@/lib/firebase';

/**
 * Uploads a browser-picked image file to Firebase Storage and returns its
 * public download URL. A File is already a Blob, so unlike the mobile app's
 * version (which fetches a local file:// URI first), this uploads directly.
 */
export async function uploadListingImage(file: File, restaurantId: string): Promise<string> {
  const path = `listings/${restaurantId}/${Date.now()}.jpg`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, file);

  return getDownloadURL(storageRef);
}

// Best-effort cleanup of a replaced avatar. Swallows errors silently — a
// stale blob left in Storage is just wasted cost, not worth failing the
// caller's save over (and previousUrl may point outside our bucket, e.g. the
// Unsplash placeholder stores.ts falls back to, which `ref()` can't resolve).
function deleteIfOwned(previousUrl: string | undefined | null): void {
  if (!previousUrl) return;
  try {
    const existingRef = ref(storage, previousUrl);
    deleteObject(existingRef).catch(() => {});
  } catch {
    // not a URL in our bucket — nothing to clean up
  }
}

/**
 * Uploads a browser-picked profile photo to Firebase Storage under the same
 * `avatars/{userId}/...` path the mobile app writes to (see storage.rules),
 * and returns its public download URL. If `previousUrl` is given and points
 * into our bucket, the old avatar is deleted after the new one uploads.
 */
export async function uploadAvatarImage(
  file: File,
  userId: string,
  previousUrl?: string | null,
): Promise<string> {
  const path = `avatars/${userId}/${Date.now()}.jpg`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  deleteIfOwned(previousUrl);

  return url;
}
