import { BrowserMultiFormatOneDReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

/**
 * A product barcode reader for browsers without their own (iPhones, mostly).
 * It's big, so import this file only with import(), when someone scans.
 */
export function createBarcodeReader(): (canvas: HTMLCanvasElement) => string {
  const formats = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A];
  const reader = new BrowserMultiFormatOneDReader(
    new Map<number, unknown>([[DecodeHintType.POSSIBLE_FORMATS, formats], [DecodeHintType.TRY_HARDER, true]]),
  );
  return (canvas) => reader.decodeFromCanvas(canvas).getText();
}
