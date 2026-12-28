import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { View } from 'react-native';
import { isBarcode } from '../lib/products';
import { useTheme } from '../theme/ThemeProvider';
import { Button, Txt } from './kit';
import { Sheet } from './Sheet';

export const canScanBarcodes: boolean = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };

/** Android's browsers can read barcodes themselves. */
async function builtInDetector(): Promise<Detector | null> {
  const Class = (window as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Class) return null;
  try {
    const formats = (await Class.getSupportedFormats()).filter((f) => ['ean_13', 'ean_8', 'upc_a', 'upc_e'].includes(f));
    return formats.includes('ean_13') ? new Class({ formats }) : null;
  } catch {
    return null;
  }
}

/** Reads barcodes from a playing video until stopped. Other browsers load a reader when it's first needed. */
async function readFrom(video: HTMLVideoElement, onText: (text: string) => void): Promise<() => void> {
  let stopped = false;
  const loop = async (read: () => Promise<string | null>) => {
    while (!stopped) {
      const text = await read().catch(() => null);
      if (text && !stopped) onText(text);
      await new Promise((r) => setTimeout(r, 150));
    }
  };
  const builtIn = await builtInDetector();
  if (builtIn) {
    void loop(async () => (await builtIn.detect(video))[0]?.rawValue ?? null);
  } else {
    const { createBarcodeReader } = await import('../lib/barcodeReader');
    const read = createBarcodeReader();
    const canvas = document.createElement('canvas');
    void loop(async () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d', { willReadFrequently: true })!.drawImage(video, 0, 0);
      return read(canvas);
    });
  }
  return () => {
    stopped = true;
  };
}

function problem(e: unknown): string {
  const name = (e as { name?: string } | null)?.name;
  if (name === 'NotAllowedError') return 'nook isn’t allowed to use the camera. Allow the camera for nook in your browser’s site settings, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'This device doesn’t seem to have a camera.';
  if (name === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.';
  return 'Couldn’t start the camera. You can type the name instead.';
}

export function BarcodeScanner({ onCode, onClose }: { onCode(code: string): void; onClose(): void }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const found = useEffectEvent(onCode);

  useEffect(() => {
    let live = true;
    let stream: MediaStream | null = null;
    let stopReading = () => {};
    const stop = () => {
      live = false;
      stopReading();
      stream?.getTracks().forEach((t) => t.stop());
    };
    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!live || !video.current) return stop();
      video.current.srcObject = stream;
      await video.current.play();
      const stopThis = await readFrom(video.current, (text) => {
        if (!live || !isBarcode(text)) return;
        stop();
        found(text);
      });
      if (live) stopReading = stopThis;
      else stopThis();
    })().catch((e) => {
      if (live) setError(problem(e));
      stop();
    });
    return stop;
  }, []);

  return (
    <Sheet visible onClose={onClose} title="Scan a barcode">
      {error ? (
        <Txt variant="bold" size={15} color={c.danger} accessibilityRole="alert">{error}</Txt>
      ) : (
        <>
          <View style={{ height: 260, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000000' }}>
            <video ref={video} muted playsInline aria-label="Camera view" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <View pointerEvents="none" style={{ position: 'absolute', left: '10%', right: '10%', top: '28%', bottom: '28%', borderWidth: 3, borderColor: '#FFFFFF', borderRadius: 16 }} />
          </View>
          <Txt size={14} color={c.muted}>Hold the barcode inside the box. nook fills in the name, and you add the expiry date.</Txt>
        </>
      )}
      <Button kind="quiet" label="Type it instead" onPress={onClose} />
    </Sheet>
  );
}
