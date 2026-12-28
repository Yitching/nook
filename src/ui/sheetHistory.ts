/** Only browsers have a Back button that needs this (sheetHistory.web.ts). */
export function useBackCloses(_open: boolean, _onClose: () => void): void {}
export function afterSheet(next: () => void): void {
  next();
}
