import { onAuthStateChanged, signInWithPopup, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';

export function initAuth(onAuthUser?: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    onAuthUser?.(user);
  });
}

export async function googleSignIn(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logoutGoogle(): Promise<void> {
  await auth.signOut();
}
