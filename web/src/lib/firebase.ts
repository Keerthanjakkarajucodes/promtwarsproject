import type { Auth, User as FirebaseUser } from 'firebase/auth';

/**
 * Firebase web config. These values are public identifiers (not secrets); access is enforced by
 * Firebase Auth and by the TRACE backend, which verifies every ID token with the Admin SDK.
 */
const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const authConfigured = Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId);

let authPromise: Promise<Auth> | null = null;

/** Loads Firebase Auth on demand so visitors who never sign in don't download it. */
export function getFirebaseAuth(): Promise<Auth> {
  if (!authConfigured) return Promise.reject(new Error('auth/not-configured'));
  authPromise ??= (async () => {
    const [{ initializeApp }, { getAuth }] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
    return getAuth(initializeApp(cfg));
  })();
  return authPromise;
}

/** Resolves with the restored Firebase user (persisted in this browser), or null. */
export async function currentFirebaseUser(): Promise<FirebaseUser | null> {
  const auth = await getFirebaseAuth();
  await auth.authStateReady();
  return auth.currentUser;
}

export async function signInWithEmail(email: string, password: string): Promise<FirebaseUser> {
  const auth = await getFirebaseAuth();
  const { signInWithEmailAndPassword } = await import('firebase/auth');
  return (await signInWithEmailAndPassword(auth, email.trim(), password)).user;
}

export async function signUpWithEmail(name: string, email: string, password: string): Promise<FirebaseUser> {
  const auth = await getFirebaseAuth();
  const { createUserWithEmailAndPassword, updateProfile } = await import('firebase/auth');
  const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(user, { displayName: name.trim() });
  await user.getIdToken(true); // refresh so the token carries the display name
  return user;
}

export async function sendReset(email: string): Promise<void> {
  const auth = await getFirebaseAuth();
  const { sendPasswordResetEmail } = await import('firebase/auth');
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutFirebase(): Promise<void> {
  if (!authPromise) return;
  const auth = await authPromise;
  const { signOut } = await import('firebase/auth');
  await signOut(auth);
}

/** Turns Firebase error codes into helpful, non-revealing messages. */
export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string; message?: string })?.code ?? (err as Error)?.message ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'That email and password don’t match an account. Check them and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Choose a stronger password: at least 8 characters with letters and numbers.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Can’t reach the sign-in service. Check your connection and try again.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'Email sign-in isn’t switched on for TRACE yet. You can still try the demo.';
    case 'auth/backend-unverified':
      return 'You signed in, but TRACE couldn’t confirm your account right now. Please try again in a minute.';
    case 'auth/not-configured':
      return 'Accounts aren’t set up on this deployment yet. You can still try the demo.';
    default:
      return 'Something went wrong while signing you in. Please try again.';
  }
}
