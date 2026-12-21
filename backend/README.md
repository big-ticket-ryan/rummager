# The sales database

Firebase, using Firestore's Enterprise edition. This folder has the security rules, the indexes and the scripts that load
data. The app's side is `../app/src/live/`. No real project exists yet: everything here runs on the local emulators.

```
npm install          # here and in ../app; also needs Java 21
npm test             # posts between two copies of the app, and checks what the rules refuse
npm run emulators    # leave running, then in ../app: EXPO_PUBLIC_EMULATOR_HOST=127.0.0.1 npm run web
npm run data -- setup   # with FIRESTORE_EMULATOR_HOST=127.0.0.1:8080, loads Belgium
```

## How it works

- `events/{id}`: a town's weekend. Written only by our scripts. `acceptingSales: false` stops new posts and edits.
- `sales/{eventId}-{address}`: one sale. The id comes from the address, so an address can't be listed twice, and posting at
  an address on the village list takes over that listing (`ownerUid` goes from null to the seller).
- Anyone can read. Posting signs the phone in anonymously; only that sign-in can change the sale afterwards.
- Phones never delete. Taking a sale down sets `status: 'removed'`. Do the same in scripts and the console, because phones
  download only what changed since last time and would never hear about a deleted record.
- Phones keep what they've downloaded, so it still shows with no signal.

## Connecting a real project

1. Create the project. Its id is permanent, so leave the app's name out of it.
2. Create a Firestore database: Enterprise edition, Native mode, real-time updates on. The edition can't be changed later.
3. Turn on Anonymous sign-in under Authentication.
4. `npx firebase deploy --only firestore --project <id>`, then `SALES_PROJECT=<id> npm run data -- setup`.
5. Build the app with `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_API_KEY` and `EXPO_PUBLIC_FIREBASE_APP_ID`, and
   `EXPO_PUBLIC_FIRESTORE_DATABASE` if the database isn't called `(default)`. Set the same name in `firebase.json` and `SALES_DATABASE`.

## Not known until there is a real project

- **Search quality and price.** The emulator refuses text and distance search. Run `npm run data -- trial`, then again after
  `npm run data -- fill 5000`. Until then the app searches on the phone, which is enough for one town.
- **The indexes.** The Firebase tool accepts the file, but only a real deploy proves it.

## Before anyone can post for real

- Phone-number sign-in. An anonymous seller loses their sale if they reinstall the app, and anyone can claim a village
  listing first.
- A limit on posts per person, App Check, content filtering, and a way to report a sale.
- Seller photos and price drops, which the Fredonia version had.

## Cost

List prices on 2026-12-21, us-central1: $0.05 per million read units, $0.26 per million write units, $0.30 per million
real-time units. Free each day: 50,000 reads, 40,000 writes, 50,000 real-time units. Google publishes no figure for how many
units a search reads, so the statewide number is a guess with a range.

| Weekend | Assumes | Estimate |
|---|---|---|
| Belgium pilot | 100 sales, 1,000 shoppers opening the app 10 times | Under $1 |
| Statewide | 20,000 sales, 100,000 shoppers, 20 opens and 20 searches each | $20 to $200, nearly all of it search |

That is the database only. It leaves out sign-in texts, photos and hosting.
