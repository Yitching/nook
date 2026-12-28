import type { Backend } from '../data/backend';
import type { Item, NewItem } from '../data/types';

const PACKS: Record<string, string> = {
  pack: 'pack', packs: 'pack', packet: 'packet', packets: 'packet', pkt: 'packet', pkts: 'packet', carton: 'carton', cartons: 'carton', bottle: 'bottle', bottles: 'bottle',
  can: 'can', cans: 'can', tin: 'tin', tins: 'tin', jar: 'jar', jars: 'jar', box: 'box', boxes: 'box', bag: 'bag', bags: 'bag', tub: 'tub', tubs: 'tub', tray: 'tray', trays: 'tray', loaf: 'loaf', loaves: 'loaf',
};
const MOST = 12;

/** "2" or "2 packs" as things that can each be tracked. null for one thing, weights, and more than anyone wants in rows. */
export function countOf(quantity: string | null | undefined): { count: number; each: string | null } | null {
  const m = quantity?.trim().toLowerCase().match(/^x? ?(\d{1,2})(?: ?([a-z]+))?$/);
  if (!m) return null;
  const count = Number(m[1]);
  if (count < 2 || count > MOST || (m[2] && !(m[2] in PACKS))) return null;
  return { count, each: m[2] ? `1 ${PACKS[m[2]]}` : null };
}

/** Milk and bread are opened one at a time. Loose things, like eggs or onions, aren't. */
export function separateByDefault(name: string, quantity: string | null | undefined): boolean {
  const n = countOf(quantity);
  if (!n) return false;
  return n.each !== null || !/[^s]s$/i.test(name.trim());
}

/** One entry for each. If it's open, only the first is: nobody opens them all at once. */
export function asSeparate(item: NewItem): NewItem[] {
  const n = countOf(item.quantity);
  if (!n) return [item];
  return Array.from({ length: n.count }, (_, i) => ({ ...item, quantity: n.each, openedOn: i === 0 ? item.openedOn : null }));
}

/** Turns "Milk 2" in Stock into two milks. Returns the ids of the new ones. */
export async function splitItem(b: Backend, item: Item): Promise<string[]> {
  const { id, homeId, name, quantity, locationId, expiryDate, openedOn, daysGoodAfterOpening } = item;
  const [first, ...rest] = asSeparate({ name, quantity, locationId, expiryDate, openedOn, daysGoodAfterOpening, private: item.visibility === 'private' });
  // First, so that nothing is added if someone has just used it up.
  await b.updateItem(homeId, id, { ...first, quantity: first.quantity ?? null });
  const added: string[] = [];
  for (const one of rest) added.push(await b.addItem(homeId, one));
  return added;
}

export async function unsplitItem(b: Backend, item: Item, added: string[]): Promise<void> {
  const { id, homeId, name, quantity, locationId, expiryDate, openedOn, daysGoodAfterOpening } = item;
  await b.updateItem(homeId, id, { name, quantity, locationId, expiryDate, openedOn, daysGoodAfterOpening });
  for (const one of added) await b.deleteItem(homeId, one);
}
