import { expect, test, vi } from 'vitest';
import { publishRules } from '../../scripts/publish-rules.mjs';

const env = {
  VERCEL_ENV: 'production',
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'nook-test' }),
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'nook-test',
};
const firebase = (live: () => Promise<unknown>) => ({ getFirestoreRuleset: live, releaseFirestoreRulesetFromSource: vi.fn(async () => ({})) });
const having = (content: string) => firebase(async () => ({ source: [{ name: 'firestore.rules', content }] }));

test('publishes changed rules, and leaves matching ones alone', async () => {
  const old = having('old');
  expect(await publishRules('new', env, async () => old)).toBe('published');
  expect(old.releaseFirestoreRulesetFromSource).toHaveBeenCalledWith('new');
  const same = having('new');
  expect(await publishRules('new', env, async () => same)).toBe('up to date');
  expect(same.releaseFirestoreRulesetFromSource).not.toHaveBeenCalled();
});

test('publishes to a project with no rules yet, but not after any other error', async () => {
  const none = firebase(async () => { throw Object.assign(new Error('none'), { code: 'security-rules/not-found' }); });
  expect(await publishRules('new', env, async () => none)).toBe('published');
  const refused = firebase(async () => { throw Object.assign(new Error('refused'), { code: 'security-rules/authentication-error' }); });
  await expect(publishRules('new', env, async () => refused)).rejects.toThrow('refused');
  expect(refused.releaseFirestoreRulesetFromSource).not.toHaveBeenCalled();
});

test('only touches the live site’s own project, and never repeats the key', async () => {
  const connect = vi.fn();
  expect(await publishRules('new', { ...env, VERCEL_ENV: 'preview' }, connect)).toMatch(/^skipped/);
  expect(await publishRules('new', { ...env, FIREBASE_SERVICE_ACCOUNT: undefined }, connect)).toMatch(/^skipped/);
  await expect(publishRules('new', { ...env, EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'other' }, connect)).rejects.toThrow('different Firebase project');
  await expect(publishRules('new', { ...env, FIREBASE_SERVICE_ACCOUNT: 'SECRET' }, connect)).rejects.toThrow(/^FIREBASE_SERVICE_ACCOUNT is not valid JSON\.$/);
  expect(connect).not.toHaveBeenCalled();
});
