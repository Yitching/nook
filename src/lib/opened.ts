import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Item } from '../data/types';

const KEY = 'nook-open-days';
const key = (name: string) => name.trim().toLowerCase();

async function kept(): Promise<Record<string, number>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
  } catch {
    return {};
  }
}

/** How long this lasts once open, from the item itself or one with the same name. */
export function lastsOnceOpen(item: Item, items: Item[]): number | null {
  if (item.daysGoodAfterOpening) return item.daysGoodAfterOpening;
  const same = items.filter((i) => key(i.name) === key(item.name) && i.openedOn && i.daysGoodAfterOpening);
  return same.sort((a, b) => b.openedOn!.localeCompare(a.openedOn!))[0]?.daysGoodAfterOpening ?? null;
}

/** The same, from what was chosen on this device long after the item has gone. */
export async function rememberedOpenDays(name: string): Promise<number | null> {
  const days = (await kept())[key(name)];
  return Number.isInteger(days) && days > 0 ? days : null;
}

export async function rememberOpenDays(name: string, days: number): Promise<void> {
  const { [key(name)]: _old, ...rest } = await kept();
  await AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...Object.entries(rest), [key(name), days]].slice(-300)))).catch(() => {});
}
