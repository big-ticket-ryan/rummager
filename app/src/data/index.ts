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
/** How far the map reaches: [west, south, east, north], from regionBounds in tools/town-data. */
export const mapReach: Frame = [-88.55, 42.95, -87.2, 44.05];
export const roadNetwork = new RoadNetwork(roads as unknown as RoadData);
