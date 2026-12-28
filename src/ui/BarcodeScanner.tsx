import type { ReactElement } from 'react';

/** The phone apps can't scan yet; the web app can (BarcodeScanner.web.tsx). */
export const canScanBarcodes: boolean = false;

export function BarcodeScanner(_: { onCode(code: string): void; onClose(): void }): ReactElement | null {
  return null;
}
