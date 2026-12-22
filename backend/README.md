# The sales database

Firebase, using Firestore's Enterprise edition. This folder has the security rules, the indexes and the scripts that load
data. The app's side is `../app/src/live/`.

The development project is `town-sales-dev` (free plan, no billing), with one database called `sales` in us-central1. The app
uses it by default, through `../app/.env`. There is no production project yet.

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

## The online test version

https://town-sales-dev.web.app is the app in a browser, for trying things on real phones. Search engines are told to skip it, but anyone
with the link can post. Update it with `npm run build:web`, then `npx firebase deploy --only hosting --project town-sales-dev`.
Take it offline with `npx firebase hosting:disable --project town-sales-dev`.

## Setting up another project

1. Create the project. Its id is permanent, so leave the app's name out of it.
2. Turn on the Cloud Firestore API, then create the database: id `sales`, Enterprise edition, Native mode, real-time updates on.
   Enterprise refuses the id `(default)`. The edition and location can't be changed later.
3. `npx firebase deploy --only firestore,auth --project <id>` sets the rules, indexes and anonymous sign-in.
4. `npm run data -- setup` with `SALES_PROJECT=<id>` loads Belgium.
5. Put the project's public ids in `../app/.env`, or in `.env.local` to try it on one computer.

## What we learned about Firestore's search

Tested on `town-sales-dev` on 2026-12-22 with Belgium's 64 sales, then with 2,000 made-up ones added.

- **Distance search** matched the app exactly and used 47 read units for 42 sales: one per sale plus about 5.
- **Word search** handles plurals, accents and some related words ("kids clothes" finds "Children's clothing"). It does not know that
  a couch is a sofa. "kayak" used 8 units for 3 results and 103 for 97.
- **One search can't combine words with distance, or offer alternatives.** "couch OR sofa" finds nothing. A filter can follow a search,
  but every match in the state is read first.

So for "near me" statewide: fetch the sales within some distance, keep them on the phone, and search them with the app's own
word matching, as it does for one town now. Word search across the whole state is still there for rare items.

## Before anyone can post for real

- Phone-number sign-in. An anonymous seller loses their sale if they reinstall the app, and anyone can claim a village
  listing first.
- A limit on posts per person, App Check, content filtering, and a way to report a sale.
- Seller photos and price drops, which the Fredonia version had.

## Cost

List prices on 2026-12-21, us-central1: $0.05 per million read units, $0.26 per million write units, $0.30 per million
real-time units. Free each day: 50,000 reads, 40,000 writes, 50,000 real-time units.

| Weekend | Assumes | Estimate |
|---|---|---|
| Belgium pilot | 100 sales, 1,000 shoppers opening the app 10 times | Under $1 |
| Statewide, searching nearby sales on the phone | 20,000 sales, 100,000 shoppers, each loading 5 areas of 500 sales | About $15 |
| Statewide, every search sent to Firestore | The same shoppers, 20 searches each, reading 1,500 matches a search | About $150 |

That is the database only. It leaves out sign-in texts, photos and hosting. Read units per result are measured; how many people
come and what they do are guesses.
