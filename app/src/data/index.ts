import { type RoadData, RoadNetwork } from '../domain/roads';
import type { AddressBook } from '../domain/addresses';
import type { Frame } from '../domain/frame';
import type { EventBundle } from '../domain/types';
import addresses from './belgium-wi/addresses.json';
import event from './belgium-wi/event.json';
import roads from './belgium-wi/roads.json';

/** The list that ships with the app. Sellers' posts are laid over it, so it also works with no signal. */
export const bundle = event as unknown as EventBundle;
/** Known addresses in town, so a seller's pin starts on their house. */
export const addressBook = addresses as unknown as AddressBook;
/** Where the bundled streets reach: [west, south, east, north], from fetchBounds in tools/town-data. */
export const townReach: Frame = [-87.95, 43.42, -87.77, 43.56];
/** Shoppers inside this box, Wisconsin, see themselves and the town together. From farther away they just see the town. */
export const mapReach: Frame = [-92.9, 42.4, -86.7, 47.1];
export const roadNetwork = new RoadNetwork(roads as unknown as RoadData);
