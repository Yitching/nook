export function repeatLabel(days: number | null): string {
  if (!days) return 'Once';
  if (days === 1) return 'Every day';
  if (days === 7) return 'Every week';
  if (days === 14) return 'Every 2 weeks';
  if (days === 30) return 'Every month';
  return `Every ${days} days`;
}
