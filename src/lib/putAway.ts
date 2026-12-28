import type { Item, Location } from '../data/types';

const NOT_KEPT = /\b(soap|detergent|softener|bleach|cleaner|tissues?|toilet (paper|roll)|kitchen (towel|roll)|paper towel|napkins?|foil|cling ?wrap|(bin|trash|garbage|rubbish) bags?|sponges?|(dish ?)?cloths?|batter(y|ies)|light ?bulbs?|candles?)\b/i;
const FREEZER = /\b(frozen|ice ?cream|dumplings?|gyoza|fish ?balls?|nuggets|popsicles?|peas)\b/i;
const BATHROOM = /\b(shampoo|conditioner|toothpaste|sunscreen|lotion|moisturi[sz]er|cream cleanser|cleanser|serum|deodorant|plasters?|razors?|eye drops|vitamins?|paracetamol|panadol)\b/i;
const PANTRY = /\b(rice|noodles?|pasta|spaghetti|flour|sugar|salt|oil|sauce|vinegar|cereal|oats|biscuits?|cookies|crackers|chips|snacks?|canned|tinned|tin|can|beans|lentils|coffee|tea|milo|honey|jam|spread|spices?|pepper|stock cubes?|nuts|bread|onions?|garlic|potato(es)?|bananas?)\b/i;

/** Whether something just bought is worth tracking in Stock, and where it probably goes. */
export function guessPlace(name: string, items: Item[], locations: Location[]): { keep: boolean; locationId: string | null } {
  const key = name.trim().toLowerCase();
  // Where it was kept last time beats any guess.
  const before = items.filter((i) => i.name.trim().toLowerCase() === key).sort((a, b) => ((a.finishedOn ?? '9') < (b.finishedOn ?? '9') ? 1 : -1))[0];
  if (before) return { keep: true, locationId: before.locationId };
  if (NOT_KEPT.test(key)) return { keep: false, locationId: null };
  const kind: Location['kind'] = FREEZER.test(key) ? 'freezer' : BATHROOM.test(key) ? 'bathroom' : PANTRY.test(key) ? 'pantry' : 'fridge';
  return { keep: true, locationId: (locations.find((l) => l.kind === kind) ?? locations[0])?.id ?? null };
}
