/** Phones running the native app have no service worker. */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  return Promise.resolve(null);
}
