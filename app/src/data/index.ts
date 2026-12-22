import { type RoadData, RoadNetwork } from '../domain/roads';
import type { EventBundle } from '../domain/types';
import event from './belgium-wi/event.json';
import roads from './belgium-wi/roads.json';

/** Sample data until the backend exists. Same shape the database will use. */
export const bundle = event as unknown as EventBundle;
export const roadNetwork = new RoadNetwork(roads as unknown as RoadData);
