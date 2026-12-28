export function repeatLabel(days: number | null): string {
  if (!days) return 'Once';
  if (days === 1) return 'Every day';
  if (days === 7) return 'Every week';
  if (days === 30) return 'Every month';
  if (days % 7 === 0) return `Every ${days / 7} weeks`;
  return `Every ${days} days`;
}
