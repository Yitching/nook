import { admin } from '../server/admin';
import { signedIn } from '../server/auth';
import { syncHome } from '../server/ledger';
import { dateIn } from '../server/reminders';

/** Called by the app after someone changes a home's expenses. */
export async function POST(request: Request): Promise<Response> {
  const who = await signedIn(request);
  if ('refused' in who) return who.refused;
  const body = await request.json().catch(() => null);
  const homeId = body?.homeId;
  const notYours = Response.json({ error: 'You’re not in that home.' }, { status: 403 });
  if (typeof homeId !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(homeId)) return notYours;
  const db = admin.db();
  const home = await db.doc(`homes/${homeId}`).get();
  if (!((home.get('memberIds') ?? []) as string[]).includes(who.uid)) return notYours;
  return Response.json(await syncHome(db, homeId, dateIn('Asia/Singapore', new Date())));
}
