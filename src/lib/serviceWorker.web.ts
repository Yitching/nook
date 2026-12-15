let registration: Promise<ServiceWorkerRegistration | null> | null = null;

/** Registers public/sw.js once: it makes the web app installable and shows notifications. */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!registration) {
    registration =
      typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => null)
        : Promise.resolve(null);
  }
  return registration;
}
