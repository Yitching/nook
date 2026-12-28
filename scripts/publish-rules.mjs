// Publishes firebase/firestore.rules to Firebase. Vercel runs this after building
// the live site, using the same FIREBASE_SERVICE_ACCOUNT key as the reminders.
// It leaves /rules-status.json on the site, so anyone can check it worked.
//
// The previous version of the app is still open on people's phones when this
// runs, so new rules must keep allowing what that version does.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Publishes the rules if they differ from the live ones. */
export async function publishRules(source, env, connect) {
  if (env.VERCEL_ENV !== 'production') return 'skipped: not the live site';
  if (!env.FIREBASE_SERVICE_ACCOUNT) return 'skipped: FIREBASE_SERVICE_ACCOUNT is not set';
  let account;
  try {
    account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  } catch {
    // The parser's own message can quote part of the key.
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON.');
  }
  if (account.project_id !== env.EXPO_PUBLIC_FIREBASE_PROJECT_ID) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is for a different Firebase project than the app.');
  }
  const rules = await connect(account);
  const live = await rules.getFirestoreRuleset().catch((e) => {
    // A new project has no rules yet.
    if (String(e?.code).endsWith('not-found')) return null;
    throw e;
  });
  if (live?.source.some((file) => file.content === source)) return 'up to date';
  await rules.releaseFirestoreRulesetFromSource(source);
  return 'published';
}

async function connectToFirebase(account) {
  const [{ cert, initializeApp }, { getSecurityRules }] = await Promise.all([
    import('firebase-admin/app'),
    import('firebase-admin/security-rules'),
  ]);
  return getSecurityRules(initializeApp({ credential: cert(account), projectId: account.project_id }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = await publishRules(readFileSync('firebase/firestore.rules', 'utf8'), process.env, connectToFirebase);
    console.log(`Database rules: ${result}`);
    writeFileSync('dist/rules-status.json', JSON.stringify({ rules: result, commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null }));
  } catch (e) {
    // Stops the deploy, so the site never goes live expecting rules that aren't there.
    console.error(`Database rules could not be published: ${e?.code ?? ''} ${e?.message ?? e}`);
    process.exit(1);
  }
}
