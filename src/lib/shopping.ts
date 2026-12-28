/** Reads what's typed into the shopping list: "Rice, Onions 3" is two things, and three onions. */
export function readList(text: string, quantity = ''): { name: string; quantity: string | null }[] {
  const parts = text.split(/[,\n]/).map((p) => p.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const seen = new Set<string>();
  return parts
    .map((part) => {
      // "Eggs x2", "Onions 3" and "Rice 5kg".
      const m = part.match(/^(.*\S) (\d+(?:\.\d+)? ?(?:kg|g|ml|l|litres?|packs?|packets?|pcs|bottles?|cans?|tins?|boxes|box|bags?|bunch(?:es)?|dozen))$/i) ?? part.match(/^(.*\S) x ?(\d{1,3})$/i) ?? part.match(/^(.*[^\d\s.]) (\d{1,2})$/);
      if (parts.length === 1 && quantity.trim()) return { name: part.slice(0, 80), quantity: quantity.trim().slice(0, 30) };
      // "2 milk", but not "3 in 1 coffee" or "7 Up".
      const first = part.match(/^(\d{1,2}) ?x? ([^\d\s].*)$/i);
      if (first && !/^(in|up)\b/i.test(first[2])) return { name: first[2].slice(0, 80), quantity: first[1] };
      return m ? { name: m[1].slice(0, 80), quantity: m[2] } : { name: part.slice(0, 80), quantity: null };
    })
    .filter(({ name }) => !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase()));
}
