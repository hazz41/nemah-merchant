import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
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
