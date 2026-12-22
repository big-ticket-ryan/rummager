# The new phone app

An Expo (React Native) app that will replace the one-page site in the folder above, which stays as a reference.
It shows Belgium's 64 sales from May 2026 on a map and in a list, with item search, a driving
route and check-offs. Sellers can post a sale, and other phones show it right away (see [../backend](../backend)). Without the
settings in `.env`, the app shows only the sales it ships with.

## Run it

Needs Node 22.13 or newer.

```
npm install
npm run web            # in a browser
npm run check          # types and tests
npm run build:preview  # the shareable browser preview, written to preview/
npm run android        # on a phone or emulator, needs the Android SDK
```

The map library has native code, so the app does not run in Expo Go.

## Where things are

- `brand.json`: the app's name. Change it here. The store id in `app.config.ts` is permanent after the first store upload.
- `src/domain/`: the rules (search, days, plan, roads, route). No screens or phone features, so tests run them directly.
- `src/data/`: Belgium's town, event and sales in the shape the database uses, plus its map, roads and addresses, and the main
  roads and places within about 35 miles (`region.json`).
- `src/live/`: the only code that talks to the database. `src/state/useSales.ts` keeps a copy of it on the phone.
- `src/map/`: the map. `TownMap.tsx` is the phone version and `TownMap.web.tsx` the browser one; both draw `style.ts`.
- `src/ui/`: screens. `src/state/`: the saved plan and the phone's location.
- `tools/town-data/`: turns a sale list (CSV) into the files in `src/data/`. See the notes at the top of each script.

## Good to know

- **It works with no signal.** Belgium's map, the roads and the sales ship inside the app. No address or routing
  service is called. "Directions" opens the phone's maps app.
- **Streets outside town need a signal.** They come from [OpenFreeMap](https://openfreemap.org): free, no key, no view
  limit, commercial use allowed, but no uptime promise. It sees which map area a phone asks for. Without it the map
  falls back to the main roads in `region.json`. The address is `STREETS_URL` in `src/map/style.ts`; before going
  statewide, host our own copy or pay for a service with an uptime promise. Keep the map credits: the license requires them.
- **Drive times are estimates.** Routes follow real roads but ignore one-way streets, turn limits and traffic.
- **Hours are only what sellers stated.** Four sales listed days. The rest are treated as open on Saturday.
- **Pins come from open address data.** Three are placed on the right street but not the exact house
  (229 and 239 Peter Thein Ave, 140 West Ln).

## Not done yet

- Running it on a real phone. The Android code bundles, but only the browser version has been used. Check first:
  street names and stop numbers on the map, which load their font differently there.
- Trying the pin-check map (`src/map/PinPicker.tsx`) and posting on a real phone. Both have only run in a browser.
- One town at a time: `src/data/index.ts` and the map components point straight at Belgium.
- iPhone and tablet checks.

Map data © OpenStreetMap contributors, Overture Maps Foundation, OpenMapTiles and OpenFreeMap. Fonts: Barlow (SIL Open Font License).
