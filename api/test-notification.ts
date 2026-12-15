import { admin } from '../server/admin';
import { sendTest } from '../server/reminders';

/** Sends a test notification to the signed-in person's devices. */
export async function POST(request: Request): Promise<Response> {
  const header = request.headers.get('authorization') ?? '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!idToken) return Response.json({ error: 'Please sign in again.' }, { status: 401 });
  let auth;
  try {
    auth = admin.auth();
  } catch {
    return Response.json({ error: 'Notifications aren’t set up on the server yet.' }, { status: 500 });
  }
  let uid: string;
  try {
    uid = (await auth.verifyIdToken(idToken)).uid;
  } catch {
    return Response.json({ error: 'Please sign in again.' }, { status: 401 });
  }
  try {
    const result = await sendTest(admin.db(), admin.messaging(), uid);
    if (result.sent === 0) {
      return Response.json({ error: 'This device isn’t signed up for notifications any more. Turn them off and on again.' }, { status: 409 });
    }
    return Response.json(result);
  } catch (e) {
    const message = e instanceof Error && e.message.includes('FIREBASE_SERVICE_ACCOUNT')
      ? 'Notifications aren’t set up on the server yet.'
      : 'Couldn’t send a test notification. Try again later.';
    return Response.json({ error: message }, { status: 500 });
  }
}
