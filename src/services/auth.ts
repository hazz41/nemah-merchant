import { signInWithEmailAndPassword } from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { AuthCredentials, AuthResult, User } from '@/types';

function mapFirebaseError(error: FirebaseError): string {
  switch (error.code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
      return 'No account found with this email or password.';
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

/**
 * Sign in with email + password. Reads the user profile (name, role, etc.)
 * from Firestore after auth, and rejects non-kitchen accounts — this
 * dashboard is merchant-only.
 */
export async function login(credentials: AuthCredentials): Promise<AuthResult> {
  try {
    const { user: firebaseUser } = await signInWithEmailAndPassword(auth, credentials.email, credentials.password);

    const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (!userDoc.exists()) {
      throw new Error('User profile not found. Please contact support.');
    }

    const data = userDoc.data();
    if (data.role !== 'kitchen') {
      throw new Error('This account is not a merchant account.');
    }

    const user: User = {
      id: firebaseUser.uid,
      name: data.name ?? firebaseUser.displayName ?? 'User',
      email: firebaseUser.email ?? credentials.email,
      role: data.role,
      avatarUrl: data.avatarUrl,
      createdAt: data.createdAt?.toDate?.()?.toISOString() ?? new Date().toISOString(),
    };

    const token = await firebaseUser.getIdToken();

    return { user, token };
  } catch (error) {
    if (error instanceof FirebaseError) {
      throw new Error(mapFirebaseError(error));
    }
    throw error;
  }
}
