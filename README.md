# nook

A shared home app: what's in the fridge and when to use it up, whose turn it is for the chores, and the little upkeep jobs a home needs. One person can belong to several homes, for example a family home with parents now and a home with a partner later. Each home has its own stock, chores, members and reminder settings.

Built with Expo (React Native, iOS, Android and web). Data lives in Firebase, and the web app deploys to Vercel, where it can be added to a phone's Home Screen like an app.

## What it does

- **Accounts**: sign up with your name, email and password; reset a forgotten password by email.
- **Homes**
  - Create a home, or join one with an invite code.
  - Switch between your homes, rename one, leave one.
  - Owners can manage members.
- **Stock**
  - Items by place (fridge, freezer, pantry, bathroom).
  - A use-by date that takes the earlier of the printed date and "good for N days once opened".
  - Grouped into expired, this week and later.
  - Mark items used or binned. Using something up can add it straight to the shopping list. What left Stock can be put back for 30 days. "Milk 2" can be tracked as two milks, each with its own opened and use-by date. "Opened it today" asks how long something lasts once open, and suggests the same next time.
  - Items can be **private**: only you see them, even inside a shared home. The server's security rules enforce this.
- **Shopping list**, shared by the home: add things with a quantity, tick them off in the shop, then put them away into Stock in one go. Things you used up lately are suggested.
- **Chores**: repeating chores with an assignee and points. Ticking one off moves it to its next date, and you can undo your own tick. A calendar shows the month's chores, upkeep and warranties, with later repeats worked out from the next date.
- **Upkeep & warranties**: jobs that repeat every few days, weeks, months or years (service the aircon, change the water filter) and warranty end dates. "Done today" moves a job to its next date. Each time is kept in the job's history, with who did it, the cost and a note.
- **Bills & expenses**: what the home pays, how often, and who usually pays. Marking a bill as paid records the amount, who paid and when, and moves it to its next date; undoing the payment makes it due again. Other spending can be added too, with a total per person for this month and last month. nook only keeps the record, it doesn't move money.
- **Connected apps**: each person can link their own [Lazy Ledger](https://github.com/Yitching/finance-tracker) with a code (Home → Connected apps). What they paid for any home goes to their ledger's Inbox, and later edits and deletes follow. What others paid is never sent. nook's server keeps the codes, where no app can read them (`server/ledger.ts`).
- **Dates** can be typed or picked from a calendar.
- **Barcode scanning** (web app) fills in an item's name. The name comes from what this device called it before, or from [Open Food Facts](https://world.openfoodfacts.org), a free public database that is sent only the barcode number.
- **Today**: what to use up soon, today's chores, upkeep coming up, a monthly "saved from the bin" meter, a streak and a points chart.
- **Live updates**: when someone else in the home adds or ticks something, it shows up on your screen without refreshing.
- **Morning reminders** by push notification, about 7am: things to use up in the next 3 days, your chores due, upkeep due soon, warranties ending in 30, 7 or 1 days, and bills due in the next 3 days or up to a week overdue. Each person picks which kinds they want for each home, and turns notifications on for each device.
- **Themes** are a per-person setting, so two people in the same home can use different ones.
  - Themes: Minimal, Sunny Side, Soda Pop, Bubblegum, Matcha Mochi, Midnight Snack.
  - Fonts: the theme's own, or Clean, Classic, Easy to read or Rounded with any theme.
  - **Fun extras** (the Nooky mascot, food faces, points, streaks) have their own switch. It is off by default on Minimal and on for the rest.
- **Installable web app**: an app icon, opens full screen from the Home Screen, and opens without a connection to show the last version.

Not built yet: push notifications in the phone apps (the web app has them), recipes.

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
   EXPO_PUBLIC_FIREBASE_VAPID_KEY=...   # only for notifications, see below
   ```

7. Restart `npx expo start`.

These values identify your Firebase project, and are safe to ship in the app: the security rules decide who can read and change what.

### Deploy the web app to Vercel

`vercel.json` already tells Vercel how to build: `npx expo export --platform web` into `dist/`, then publishing the database rules, sending every page to `index.html` so links like `/stock` work on refresh.

1. In Vercel, open the project → **Settings → Environment Variables**. Add the four `EXPO_PUBLIC_FIREBASE_*` values above for Production (and Preview, if you want previews to work).
2. **Redeploy**. Expo bakes these values in at build time, so a deploy from before you added them still runs in demo mode.
3. In Firebase, **Authentication → Settings → Authorized domains**: add your Vercel domain (for example `nook-yourname.vercel.app`). That keeps password reset links and future sign-in options working there.

Once `FIREBASE_SERVICE_ACCOUNT` is set (see below), every deploy of the live site also publishes `firebase/firestore.rules` if they changed (`scripts/publish-rules.mjs`), so there's nothing to paste. `/rules-status.json` on the site says what happened. If publishing fails, the deploy stops and the previous version stays up.

### Turn on morning reminders

Reminders need three more settings in Vercel. Two keys come from Firebase, and one password you make up.

1. **The web push key.** In Firebase, **Project settings → Cloud Messaging**. Under **Web configuration → Web Push certificates**, press **Generate key pair**. Copy the long key that appears.
   - In Vercel, add it as `EXPO_PUBLIC_FIREBASE_VAPID_KEY`.
2. **The server key.** In Firebase, **Project settings → Service accounts**, press **Generate new private key**. A `.json` file downloads.
   - In Vercel, add a variable called `FIREBASE_SERVICE_ACCOUNT`. Open the file in a text editor, copy everything in it, and paste it in as the value.
   - Keep this file secret. Don't commit it, and delete the download once it's in Vercel. It can read and change everything in your Firebase project.
3. **The cron password.** In Vercel, add `CRON_SECRET` with any long random text (16 characters or more). Vercel sends it with the daily job so nobody else can trigger it.
4. **Redeploy.**
5. Open nook, go to **Home → Notifications on this device**, turn it on and press **Send a test notification**.

On an **iPhone**, notifications only work once nook is on the Home Screen: open the site in Safari, tap **Share → Add to Home Screen**, then open nook from the new icon. On Android and computers, they work in the browser.

The reminders go out once a day at 23:00 UTC, which is 7am in Singapore. To change it, edit the `crons` schedule in `vercel.json`. Vercel's free plan runs a cron at most once a day, and may run it any time within that hour.

The pieces:
- `src/data/firebase/notifications.web.ts` asks for permission and saves the device's push token in `users/{uid}/devices`.
- `api/daily-reminders.ts` is the daily job; `server/reminders.ts` builds each person's digest with the same privacy rules as the app (shared items, plus only your own private ones).
- `api/test-notification.ts` sends the test.
- `public/sw.js` shows the notification and opens nook when you tap it.

### Add nook to your Home Screen

- **iPhone**: in Safari, **Share → Add to Home Screen**.
- **Android**: in Chrome, **⋮ → Add to Home screen** (or **Install app**).

It then opens full screen with the nook icon, like an app.

### Phone apps for the App Store and Google Play

The app is ready to build with EAS, Expo's build service. `app.json` sets the app ID `com.yitching.nook` for both stores, and `eas.json` has two build types: `preview` for testing on your own phone, `production` for the stores.

You need:
- an [Expo account](https://expo.dev/signup) (free);
- for the App Store, an Apple Developer account (US$99 a year);
- for Google Play, a Google Play developer account (US$25, one time).

Then:

```bash
npx eas-cli login
```

```bash
npx eas-cli env:create --environment production --environment preview --name EXPO_PUBLIC_FIREBASE_API_KEY --value YOUR-KEY --visibility plaintext
```

Do the same for `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` and `EXPO_PUBLIC_FIREBASE_APP_ID`. Without them the phone apps run in demo mode.

```bash
npx eas-cli build --profile preview --platform android
```

That gives you an Android app file you can install on your phone to try. For the stores, build with `--profile production` and send it with `npx eas-cli submit`.

The phone apps don't get push notifications yet; that needs Apple and Google push keys and more work. Until then, the Home Screen web app is the way to get reminders.

## How the data is protected

The security rules in `firebase/firestore.rules` enforce these:

- You can only see homes you belong to, and only their stock, chores and members.
- Private items are visible only to their owner. Other members of the home can't read them.
- Joining a home needs a valid invite code, and codes expire after 7 days.
- Only owners rename the home, choose other owners or remove people.
- The last owner can't leave while other people are still in the home.
- Chore points match the chore, and you can only undo your own.
- The shopping list and upkeep are shared by the home's members; only you can say you added or ticked something.
- Bills and expenses are shared by the home's members: anyone in the home can see, edit and delete them.
- Your profile and your devices' push tokens are private; housemates see only the name on the home's member list.

## Checks

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run test:firebase
```

- `npm test` runs the expiry and progress logic and the demo backend (vitest).
- `npm run test:firebase` starts the Firebase Auth and Firestore emulators (needs Java) and runs three suites: attacks on the security rules (`firebase/rules.test.ts`), the real Firebase backend acting as two people (`src/data/firebase/backend.firebase.test.ts`), and the morning reminder job with a pretend sender (`server/reminders.firebase.test.ts`).

## Layout

```
src/app/          screens (Expo Router)
src/screens/      sign-in and first-home setup
src/ui/           shared components, mascot and icons
src/theme/        theme tokens and provider
src/data/         backend interface, Firebase and demo backends, app state
src/lib/          dates, expiry, chores, upkeep and progress logic
firebase/         Firestore security rules and their tests
api/              Vercel functions: the daily reminders and the test notification
server/           the reminder digest, used by api/
scripts/          publishes the database rules during a deploy
public/           web app manifest, icons and service worker
```
