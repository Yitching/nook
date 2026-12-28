import { execFileSync } from 'node:child_process';
import { expect, test } from 'vitest';

// Vercel's Node refuses to require() ES modules, though Node 22 allows it elsewhere.
// If this fails, every function in api/ crashes on Vercel: see "overrides" in package.json.
test('firebase-admin loads the way Vercel loads it', () => {
  const script = "for (const m of ['app', 'auth', 'firestore', 'messaging']) require('firebase-admin/' + m); console.log('ok')";
  const out = execFileSync(process.execPath, ['--no-experimental-require-module', '-e', script], { encoding: 'utf8' });
  expect(out.trim()).toBe('ok');
}, 20_000);
