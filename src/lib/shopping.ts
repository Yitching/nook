export type Wanted = { name: string; quantity: string | null };

const UNIT = String.raw`(?:kg|g|ml|l|litres?|packs?|packets?|pkts?|pcs|pieces?|bottles?|cans?|tins?|jars?|boxes|box|bags?|bunch(?:es)?|rolls?|loaves|loaf|trays?|dozen)`;
/** Words that come with a number that's part of the name: Omega 3, 7 Up, 50 Plus, 5 spice. */
const NUMBERED = /^(omega|vitamin|spf|type|formula|stage|size|step|level|grade|number|no|up|plus|spice|in|ply)$/i;

/** Whether a bare number next to this one word says how many: "eggs 30" or "milk 2", not "Heinz 57". */
function countable(word: string, n: number): boolean {
  return !NUMBERED.test(word) && (/[^s]s$/i.test(word) || n <= 12);
}

/** Reads "Rice 5kg", "Eggs x2", "2 milk" or "Onions 3". When it isn't sure, the name stays whole. */
export function readAmount(text: string): Wanted {
  const s = text.trim().replace(/\s+/g, ' ');
  const found = (name: string, quantity: string): Wanted => ({ name: name.slice(0, 80), quantity });
  let m: RegExpMatchArray | null;
  if ((m = s.match(new RegExp(`^(.*\\S) (\\d+(?:\\.\\d+)? ?${UNIT})$`, 'i')))) return found(m[1], m[2]);
  if ((m = s.match(new RegExp(`^(\\d+(?:\\.\\d+)? ?${UNIT})(?: of)? (\\D.*)$`, 'i')))) return found(m[2], m[1]);
  if ((m = s.match(/^(.*\S) x ?(\d{1,3})$/i))) return found(m[1], m[2]);
  if ((m = s.match(/^(\d{1,3}) ?x (\D.*)$/i))) return found(m[2], m[1]);
  if ((m = s.match(/^([^\s\d]+) (\d{1,2})$/)) && countable(m[1], Number(m[2]))) return found(m[1], m[2]);
  if ((m = s.match(/^(\d{1,2}) ([^\s\d]+)$/)) && countable(m[2], Number(m[1]))) return found(m[2], m[1]);
  return { name: s.slice(0, 80), quantity: null };
}

/** Reads what's typed into the shopping list: "Rice 5kg, Onions 3" is two things. */
export function readList(text: string, quantity = ''): Wanted[] {
  const parts = text.split(/[,\n]/).map((p) => p.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const seen = new Set<string>();
  return parts
    .map((part) => (parts.length === 1 && quantity.trim() ? { name: part.slice(0, 80), quantity: quantity.trim().slice(0, 30) } : readAmount(part)))
    .filter(({ name }) => !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase()));
}
