import { admin } from './admin';

/** Who sent this request, or the reply to send back if they aren't signed in. */
export async function signedIn(request: Request): Promise<{ uid: string } | { refused: Response }> {
  const header = request.headers.get('authorization') ?? '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  const refused = { refused: Response.json({ error: 'Please sign in again.' }, { status: 401 }) };
  if (!idToken) return refused;
  let auth;
  try {
    auth = admin.auth();
  } catch {
    return { refused: Response.json({ error: 'Connected apps aren’t set up on the server yet.' }, { status: 500 }) };
  }
  try {
    return { uid: (await auth.verifyIdToken(idToken)).uid };
  } catch {
    return refused;
  }
}
