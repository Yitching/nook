/** Bigger words, for whoever wants them. The rules list these too. null is the normal size. */
export const TEXT_SIZES = ['large', 'xlarge'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

const SCALE: Record<TextSize, number> = { large: 1.15, xlarge: 1.3 };

export function isTextSize(value: unknown): value is TextSize {
  return typeof value === 'string' && (TEXT_SIZES as readonly string[]).includes(value);
}

export function textScale(size: TextSize | null | undefined): number {
  return size ? SCALE[size] : 1;
}

/** Headings are big already, so past 20 they grow half as much and still fit. */
export function scaled(size: number, scale: number): number {
  const small = Math.min(size, 20);
  return Math.round((small * scale + (size - small) * (1 + (scale - 1) / 2)) * 10) / 10;
}
