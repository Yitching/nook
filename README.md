# nook

A shared home app: what's in the fridge and when to use it up, whose turn it is for the chores, and the little upkeep jobs a home needs. One person can belong to several homes, for example a family home with parents now and a home with a partner later. Each home has its own stock, chores, members and reminder settings.

Built with Expo (React Native, iOS, Android and web) and Supabase.

## What's in this first version

- **Homes**
  - Create a home, or join one with an invite code.
  - Switch between your homes, rename one, leave one.
  - Owners can manage members.
- **Stock**
  - Items by place (fridge, freezer, pantry, bathroom).
  - A use-by date that takes the earlier of the printed date and "good for N days once opened".
  - Grouped into expired, this week and later.
  - Mark items used or binned.
  - Items can be **private**: only you see them, even inside a shared home. The database rules enforce this.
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

Without Supabase settings the app runs in **demo mode**:
- All data stays on the device.
- It comes with sample data: a Family home with Mum and Dad, and a Home with Alvin.
- "Reset demo data" in Home settings restores the sample data.

### Connect to Supabase

1. Create a Supabase project.
2. Apply the migration in `supabase/migrations/`. With the Supabase CLI, run `supabase db push`. Or paste the file into the SQL editor.
3. In Authentication, turn on email sign-in with a one-time code. The app asks for the 6-digit code, so the email template must include `{{ .Token }}`.
4. Create `.env.local` in the project root:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

5. Restart `npx expo start`.

## How the data is protected

All access goes through Postgres row-level security (`supabase/migrations/20261212000000_init.sql`):

- You can only see homes you belong to, and only their stock, chores and members.
- Private items are visible only to their owner. Other members of the home can't read them.
- Joining, inviting, leaving, changing roles and completing chores go through database functions that check membership and roles.
- The last owner can't leave while other people are still in the home.
- Invite codes expire after 7 days.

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

- `npm test` runs the expiry and progress logic and the demo backend (vitest).
- `npm run test:db` starts a throwaway local Postgres 16 and runs `supabase/tests/rls_test.sql` against the migration. That covers the privacy rules, invites, roles and chores, and needs `initdb`, `pg_ctl` and `psql` on the PATH.

## Layout

```
src/app/          screens (Expo Router)
src/screens/      sign-in and first-home setup
src/ui/           shared components, mascot and icons
src/theme/        theme tokens and provider
src/data/         backend interface, Supabase and demo backends, app state
src/lib/          dates, expiry, chores and progress logic
supabase/         migration and database tests
```
