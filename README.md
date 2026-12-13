# nook

A shared home app: what's in the fridge and when to use it up, whose turn it is for the chores, and the little upkeep jobs a home needs. One person can belong to several homes, for example a family home with parents now and a home with a partner later. Each home has its own stock, chores, members and reminder settings.

Built with Expo (React Native, iOS, Android and web). Data lives in Firebase (Supabase also works), and the web app deploys to Vercel.

## What's in this first version

- **Accounts**: sign up with your name, email and password; reset a forgotten password by email.
- **Homes**
  - Create a home, or join one with an invite code.
  - Switch between your homes, rename one, leave one.
  - Owners can manage members.
- **Stock**
  - Items by place (fridge, freezer, pantry, bathroom).
  - A use-by date that takes the earlier of the printed date and "good for N days once opened".
  - Grouped into expired, this week and later.
  - Mark items used or binned.
  - Items can be **private**: only you see them, even inside a shared home. The server's security rules enforce this.
- **Chores**: repeating chores with an assignee and points. Ticking one off moves it to its next date, and you can undo your own tick.
- **Today**: what to use up soon, today's chores, a monthly "saved from the bin" meter, a streak and a points chart.
- **Themes** are a per-person setting, so two people in the same home can use different ones.
  - Themes: Minimal, Sunny Side, Soda Pop, Bubblegum, Matcha Mochi, Midnight Snack.
  - **Fun extras** (the Nooky mascot, food faces, points, streaks) have their own switch. It is off by default on Minimal and on for the rest.
- **Reminder settings** for each home: expiring items, chores, upkeep. They are stored per home; push delivery is not built yet.

Not built yet: shared shopping lists (the Lists tab is a placeholder), upkeep and warranty tracking, push notifications, recipes and the final app icon.

## Run it

```bash
npm install
```

```bash
npx expo start
```

Then open it in Expo Go, an emulator, or press `w` for the web.

### Demo mode

Without any server settings the app runs in **demo mode**:
- All data stays on the device.
- It comes with sample data: a Family home with Mum and Dad, and a Home with Alvin.
- "Reset demo data" in Home settings restores the sample data.

### Connect to Firebase

1. In the [Firebase console](https://console.firebase.google.com), create a project. Google Analytics isn't needed.
2. **Authentication → Get started → Sign-in method**: turn on **Email/Password**.
3. **Firestore Database → Create database**. Pick a location near you and start in **production mode**.
4. Put nook's security rules in place. Either:
   - paste `firebase/firestore.rules` into **Firestore → Rules** and press **Publish**, or
   - run `npx firebase login`, then `npx firebase deploy --only firestore:rules --project YOUR-PROJECT-ID`.

   Without these rules Firestore refuses everything, and nook can't work.
5. **Project settings → General → Your apps**: add a **Web app** (the `</>` icon). Copy `apiKey`, `projectId`, `authDomain` and `appId` from the config it shows.
6. Create `.env.local` in the project root:

   ```
   EXPO_PUBLIC_FIREBASE_API_KEY=...
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=...
   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   EXPO_PUBLIC_FIREBASE_APP_ID=...
   ```

7. Restart `npx expo start`.

These values identify your Firebase project, and are safe to ship in the app: the security rules decide who can read and change what.

### Deploy the web app to Vercel

`vercel.json` already tells Vercel how to build: `npx expo export --platform web` into `dist/`, sending every page to `index.html` so links like `/stock` work on refresh.

1. In Vercel, open the project → **Settings → Environment Variables**. Add the four `EXPO_PUBLIC_FIREBASE_*` values above for Production (and Preview, if you want previews to work).
2. **Redeploy**. Expo bakes these values in at build time, so a deploy from before you added them still runs in demo mode.
3. In Firebase, **Authentication → Settings → Authorized domains**: add your Vercel domain (for example `nook-yourname.vercel.app`). That keeps password reset links and future sign-in options working there.

### Supabase instead

nook also runs on Supabase. It uses Supabase only when the Firebase settings are absent.

1. Create a Supabase project.
2. Apply the migration in `supabase/migrations/`. With the Supabase CLI, run `supabase db push`. Or paste the file into the SQL editor.
3. In Authentication, turn on email sign-in with a one-time code. The app asks for the 6-digit code, so the email template must include `{{ .Token }}`.
4. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`, and restart.

## How the data is protected

Firebase uses the security rules in `firebase/firestore.rules`. Supabase uses row-level security in `supabase/migrations/20261212000000_init.sql`. Both enforce the same things:

- You can only see homes you belong to, and only their stock, chores and members.
- Private items are visible only to their owner. Other members of the home can't read them.
- Joining a home needs a valid invite code, and codes expire after 7 days.
- Only owners rename the home, choose other owners or remove people.
- The last owner can't leave while other people are still in the home.
- Chore points match the chore, and you can only undo your own.
- Your profile is private; housemates see only the name on the home's member list.

## Checks

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run test:db
```

```bash
npm run lint
```

```bash
npm run test:firebase
```

- `npm test` runs the expiry and progress logic and the demo backend (vitest).
- `npm run test:firebase` starts the Firebase Auth and Firestore emulators (needs Java) and runs two suites: attacks on the security rules (`firebase/rules.test.ts`), and the real Firebase backend acting as two people (`src/data/firebase/backend.firebase.test.ts`).
- `npm run test:db` starts a throwaway local Postgres 16 and runs `supabase/tests/rls_test.sql` against the migration. That covers the privacy rules, invites, roles and chores, and needs `initdb`, `pg_ctl` and `psql` on the PATH.

## Layout

```
src/app/          screens (Expo Router)
src/screens/      sign-in and first-home setup
src/ui/           shared components, mascot and icons
src/theme/        theme tokens and provider
src/data/         backend interface, Firebase, Supabase and demo backends, app state
firebase/         Firestore security rules and their tests
src/lib/          dates, expiry, chores and progress logic
supabase/         Supabase migration and database tests
```
