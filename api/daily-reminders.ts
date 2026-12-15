import { admin } from '../server/admin';
import { buildDigests, sendDigests } from '../server/reminders';

/**
 * Sends everyone's morning digest. Vercel runs this every morning (see
 * "crons" in vercel.json) and signs the call with CRON_SECRET.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: 'CRON_SECRET is not set.' }, { status: 500 });
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ error: 'Not allowed.' }, { status: 401 });
  }
  const db = admin.db();
  const digests = await buildDigests(db, new Date());
  const result = await sendDigests(db, admin.messaging(), digests);
  return Response.json({ devices: digests.length, ...result });
}
