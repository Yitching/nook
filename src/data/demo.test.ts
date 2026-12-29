import { splitItem, unsplitItem } from '../lib/separate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DemoBackend } from './demo';
import { homeProgress, stockRows, todaysChores } from './derive';
import { addMonths, today } from '../lib/dates';

// vi.mock is hoisted above the imports.
vi.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    default: {
      getItem: async (k: string) => store.get(k) ?? null,
      setItem: async (k: string, v: string) => void store.set(k, v),
      clear: async () => store.clear(),
    },
  };
});

let demo: DemoBackend;

beforeEach(async () => {
  demo = new DemoBackend();
  await demo.reset();
});

describe('demo backend', () => {
  it('starts signed in with two homes', async () => {
    expect(await demo.currentUserId()).toBe('u-you');
    const homes = await demo.listHomes();
    expect(homes.map((h) => h.name)).toEqual(['Family home', 'Home with Alvin']);
    expect(homes[0].memberNames).toEqual(['You', 'Mum', 'Dad']);
  });

  it("hides other people's private items", async () => {
    const snap = await demo.loadHome('h-family');
    const names = snap.items.map((i) => i.name);
    expect(names).toContain('Eye drops');
    expect(names).not.toContain("Mum's hand cream");
  });

  it('adds a private item that only you own', async () => {
    await demo.addItem('h-family', {
      name: 'Vitamins', locationId: 'h-family-bathroom', expiryDate: null,
      openedOn: today(), daysGoodAfterOpening: 90, private: true,
    });
    const item = (await demo.loadHome('h-family')).items.find((i) => i.name === 'Vitamins');
    expect(item?.visibility).toBe('private');
    expect(item?.ownerId).toBe('u-you');
  });

  it('moves a used item out of Stock and into the saved count', async () => {
    const before = await demo.loadHome('h-family');
    const spinach = before.items.find((i) => i.name === 'Baby spinach')!;
    await demo.finishItem('h-family', spinach.id, 'used');
    const after = await demo.loadHome('h-family');
    expect(stockRows(after).some((r) => r.item.id === spinach.id)).toBe(false);
    expect(homeProgress(after, 'u-you').used).toBe(homeProgress(before, 'u-you').used + 1);
  });

  it('completes and undoes a chore, with points', async () => {
    const before = homeProgress(await demo.loadHome('h-family'), 'u-you').myPoints;
    await demo.completeChore('h-family', 'c-plants');
    let snap = await demo.loadHome('h-family');
    const row = todaysChores(snap, 'u-you').find((c) => c.chore.id === 'c-plants')!;
    expect(row.done).toBe(true);
    expect(homeProgress(snap, 'u-you').myPoints).toBe(before + 10);
    await demo.uncompleteChore('h-family', row.myCompletionId!);
    snap = await demo.loadHome('h-family');
    expect(todaysChores(snap, 'u-you').find((c) => c.chore.id === 'c-plants')?.done).toBe(false);
  });

  it('does not let the only owner walk out on the family', async () => {
    await expect(demo.leaveHome('h-family')).rejects.toThrow('Make someone else an owner');
  });

  it('creates a home with the usual locations', async () => {
    const id = await demo.createHome('Holiday flat');
    const snap = await demo.loadHome(id);
    expect(snap.locations.map((l) => l.name)).toEqual(['Fridge', 'Freezer', 'Pantry', 'Bathroom']);
  });

  it('refuses unknown invite codes', async () => {
    await expect(demo.joinHome('ABCD-EFGH')).rejects.toThrow('wrong or has expired');
  });

  it('remembers the look you pick', async () => {
    await demo.updateProfile({ theme: 'sunny', funExtras: false });
    expect(await demo.getProfile()).toMatchObject({ theme: 'sunny', funExtras: false });
  });
});

describe('today helpers on the sample data', () => {
  it('gives the 5-day streak and a points table', async () => {
    const progress = homeProgress(await demo.loadHome('h-family'), 'u-you');
    expect(progress.streak).toBe(5);
    expect(progress.leaderboard.map((p) => p.name)).toContain('Mum');
    expect(progress.savedPercent).toBe(88);
  });

  it('puts expired items first in Stock', async () => {
    const rows = stockRows(await demo.loadHome('h-family'));
    expect(rows[0].item.name).toBe('Leftover curry');
    expect(rows[0].bucket).toBe('expired');
    expect(rows.find((r) => r.item.name === 'Fresh milk')?.label).toBe('Tomorrow');
  });

  it('edits items, chores and upkeep, and deletes chores', async () => {
    let snap = await demo.loadHome('h-family');
    const milk = snap.items.find((i) => i.name === 'Fresh milk')!;
    await demo.updateItem('h-family', milk.id, { name: ' Oat milk ', locationId: null, expiryDate: '2027-01-05', openedOn: null, daysGoodAfterOpening: null });
    await demo.updateChore('h-family', 'c-plants', { title: 'Water the herbs', assigneeId: null, points: 5, repeatEveryDays: 2, nextDue: '2027-01-03' });
    const job = snap.upkeep.find((u) => u.kind === 'task')!;
    await demo.updateUpkeep('h-family', job.id, { title: 'Clean the aircon', kind: 'task', repeatEveryMonths: 6, nextDue: '2027-02-01', notes: ' Call first ' });

    snap = await demo.loadHome('h-family');
    expect(snap.items.find((i) => i.id === milk.id)).toMatchObject({ name: 'Oat milk', expiryDate: '2027-01-05', visibility: milk.visibility, status: 'active' });
    expect(snap.chores.find((c) => c.id === 'c-plants')).toMatchObject({ title: 'Water the herbs', assigneeId: null, points: 5, repeatEveryDays: 2, nextDue: '2027-01-03' });
    expect(snap.upkeep.find((u) => u.id === job.id)).toMatchObject({ title: 'Clean the aircon', repeatEveryMonths: 6, nextDue: '2027-02-01', notes: 'Call first' });

    await demo.deleteChore('h-family', 'c-plants');
    expect((await demo.loadHome('h-family')).chores.some((c) => c.id === 'c-plants')).toBe(false);
  });

  it('keeps a shopping list per home', async () => {
    await demo.addListItem('h-family', '  Milk ', '2');
    let list = (await demo.loadHome('h-family')).listItems;
    const milk = list.find((l) => l.name === 'Milk')!;
    expect(milk).toMatchObject({ quantity: '2', checked: false, addedBy: 'u-you' });
    expect((await demo.loadHome('h-alvin')).listItems.some((l) => l.name === 'Milk')).toBe(false);

    await demo.updateListItem('h-family', milk.id, ' Oat milk ', '3 cartons');
    list = (await demo.loadHome('h-family')).listItems;
    expect(list.find((l) => l.id === milk.id)).toMatchObject({ name: 'Oat milk', quantity: '3 cartons', checked: false });
    await expect(demo.updateListItem('h-family', milk.id, '  ', null)).rejects.toThrow('Type what you need.');

    await demo.setListItemChecked('h-family', milk.id, true);
    list = (await demo.loadHome('h-family')).listItems;
    expect(list.find((l) => l.id === milk.id)).toMatchObject({ checked: true, checkedBy: 'u-you' });

    await demo.removeListItems('h-family', list.filter((l) => l.checked).map((l) => l.id));
    list = (await demo.loadHome('h-family')).listItems;
    expect(list.some((l) => l.checked)).toBe(false);
    expect(list.length).toBeGreaterThan(0);
  });

  it('splits an opened pair into two, with only one open, and puts it back', async () => {
    const id = await demo.addItem('h-family', { name: 'Soy milk', quantity: '2', locationId: null, expiryDate: '2027-03-01', openedOn: today(), daysGoodAfterOpening: 7, private: true });
    const milks = async () => (await demo.loadHome('h-family')).items.filter((i) => i.name === 'Soy milk');
    const [before] = await milks();
    const added = await splitItem(demo, before);
    expect((await milks()).map((i) => [i.quantity, i.openedOn, i.expiryDate, i.visibility])).toEqual([[null, today(), '2027-03-01', 'private'], [null, null, '2027-03-01', 'private']]);
    await unsplitItem(demo, before, added);
    expect(await milks()).toEqual([before]);
    await demo.deleteItem('h-family', id);
  });

  it('tracks upkeep and moves a repeating job on when done', async () => {
    await demo.addUpkeep('h-family', { title: 'Descale the kettle', kind: 'task', repeatEveryMonths: 2, nextDue: today(), notes: null });
    let job = (await demo.loadHome('h-family')).upkeep.find((u) => u.title === 'Descale the kettle')!;
    await demo.completeUpkeep('h-family', job.id, { doneOn: today(), by: null, costCents: null, note: null });
    job = (await demo.loadHome('h-family')).upkeep.find((u) => u.id === job.id)!;
    expect(job.lastDone).toBe(today());
    expect(job.nextDue).toBe(addMonths(today(), 2));
    await demo.deleteUpkeep('h-family', job.id);
    expect((await demo.loadHome('h-family')).upkeep.some((u) => u.id === job.id)).toBe(false);
  });

  it('puts back used, deleted and done things', async () => {
    const load = () => demo.loadHome('h-family');
    const item = (await load()).items[0];
    await demo.finishItem('h-family', item.id, 'used');
    await demo.restoreItem('h-family', item);
    expect((await load()).items.find((i) => i.id === item.id)).toEqual(item);
    await demo.deleteItem('h-family', item.id);
    await demo.restoreItem('h-family', item);
    expect((await load()).items.filter((i) => i.id === item.id)).toEqual([item]);
    const job = (await load()).upkeep.find((u) => u.kind === 'task')!;
    await demo.completeUpkeep('h-family', job.id, { doneOn: today(), by: null, costCents: null, note: null });
    await demo.restoreUpkeep('h-family', job);
    expect((await load()).upkeep.find((u) => u.id === job.id)).toEqual(job);
  });

  it('pays bills, records who paid, and can undo it', async () => {
    let snap = await demo.loadHome('h-family');
    const internet = snap.bills.find((b) => b.title === 'Internet')!;
    await demo.payBill('h-family', internet.id, { amountCents: 4990, paidBy: 'u-you', paidOn: today() });
    snap = await demo.loadHome('h-family');
    expect(snap.bills.find((b) => b.id === internet.id)!.nextDue! > internet.nextDue!).toBe(true);
    const paid = snap.expenses.find((e) => e.billId === internet.id)!;
    expect(paid).toMatchObject({ title: 'Internet', amountCents: 4990, paidBy: 'u-you' });
    await demo.deleteExpense('h-family', paid.id);
    snap = await demo.loadHome('h-family');
    expect(snap.bills.find((b) => b.id === internet.id)!.nextDue).toBe(internet.nextDue);
    expect((await demo.loadHome('h-alvin')).bills).toEqual([]);
  });
});
