import type { Auth } from 'firebase/auth';
import type { ConnectedApps } from '../backend';

/** The phone apps have no server address to call yet; the web app does (connections.web.ts). */
export function makeConnections(_: { auth: Auth }): ConnectedApps | null {
  return null;
}
