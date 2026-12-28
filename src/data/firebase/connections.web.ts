import type { Auth } from 'firebase/auth';
import { FriendlyError, type ConnectedApps, type LedgerStatus } from '../backend';

/** Connected apps, through nook's own server, which keeps the codes. */
export function makeConnections({ auth }: { auth: Auth }): ConnectedApps | null {
  const request = async (path: string, method: string, body?: unknown, keepalive = false) => {
    const user = auth.currentUser;
    if (!user) throw new FriendlyError('Please sign in again.');
    const headers: Record<string, string> = { Authorization: `Bearer ${await user.getIdToken()}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response: Response;
    try {
      response = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive });
    } catch {
      throw new FriendlyError('Couldn’t connect. Check your internet and try again.');
    }
    const reply = await response.json().catch(() => ({}));
    if (!response.ok) throw new FriendlyError(reply.error ?? 'Something went wrong. Try again later.');
    return reply as { lazyLedger: LedgerStatus };
  };
  return {
    ledgerStatus: async () => (await request('/api/connections', 'GET')).lazyLedger,
    connectLedger: async (code) => void (await request('/api/connections', 'POST', { code })),
    disconnectLedger: async () => void (await request('/api/connections', 'DELETE')),
    // Finishes even if nook is closed straight after.
    expensesChanged: (homeId) => void request('/api/sync-ledger', 'POST', { homeId }, true).catch(() => {}),
  };
}
