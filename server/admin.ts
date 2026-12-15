import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

/**
 * The Admin SDK, signed in as the project's service account. Set
 * FIREBASE_SERVICE_ACCOUNT in Vercel to the JSON key from Firebase:
 * Project settings → Service accounts → Generate new private key.
 */
function app(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set.');
  const account = JSON.parse(raw);
  return initializeApp({ credential: cert(account), projectId: account.project_id });
}

export const admin = {
  db: () => getFirestore(app()),
  auth: () => getAuth(app()),
  messaging: () => getMessaging(app()),
};
