import { admin } from '../server/admin';
import { signedIn } from '../server/auth';
import { connectLedger, disconnectLedger, ledgerStatus } from '../server/ledger';

/** Your connected apps. Codes are kept on the server and never sent back. */
export async function GET(request: Request): Promise<Response> {
  const who = await signedIn(request);
  if ('refused' in who) return who.refused;
  return Response.json({ lazyLedger: await ledgerStatus(admin.db(), who.uid) });
}

export async function POST(request: Request): Promise<Response> {
  const who = await signedIn(request);
  if ('refused' in who) return who.refused;
  const body = await request.json().catch(() => null);
  const problem = await connectLedger(admin.db(), who.uid, body?.code);
  return problem ? Response.json({ error: problem }, { status: 400 }) : Response.json({ lazyLedger: 'connected' });
}

export async function DELETE(request: Request): Promise<Response> {
  const who = await signedIn(request);
  if ('refused' in who) return who.refused;
  await disconnectLedger(admin.db(), who.uid);
  return Response.json({ lazyLedger: 'off' });
}
