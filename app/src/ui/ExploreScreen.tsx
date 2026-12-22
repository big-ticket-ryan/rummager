import { useMemo, useState } from 'react';
import { FlatList, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { bundle, mapReach } from '../data';
import { eventDateLabel, eventDates, isOpenOn, weekday } from '../domain/days';
import type { Plan } from '../domain/plan';
import { type SearchHit, searchSales } from '../domain/search';
import type { LngLat, Sale } from '../domain/types';
import { metersBetween } from '../domain/roads';
import { milesLabel } from '../domain/route';
import { awayLabel, frameAround, frameFromHere, metersToTown, townFrame } from '../domain/frame';
import type { Pin } from '../map/style';
import { TownMap } from '../map/TownMap';
import { canLocate } from '../state/useHere';
import { Icon } from './Icon';
import { Button, Empty, ItemLine, MustButton, saleTitle, Status } from './parts';
import { color, font } from './theme';

const { town, event } = bundle;
const TRY = ['Kayak', 'Tools', 'Baby', 'Furniture', 'Vintage', 'Lego', 'Bikes'];

export interface Filters {
  query: string;
  day: string | null;
  only: 'must' | 'unvisited' | 'mine' | null;
}

export interface LocationState {
  here: LngLat | null;
  problem: string | null;
  locate: () => void;
}

interface Props {
  mode: 'map' | 'list';
  sales: Sale[];
  /** The seller using this phone, once they have posted. */
  uid: string | null;
  /** Missing when the app was built without a backend. */
  onPost?: () => void;
  plan: Plan;
  filters: Filters;
  setFilters: (filters: Filters) => void;
  location: LocationState;
  onMust: (id: string) => void;
  onOpen: (id: string) => void;
}

function pinFor(sale: Sale, plan: Plan): Pin {
  const mark = plan.marks[sale.id];
  const icon = mark?.visit ?? (mark?.must ? 'must' : sale.kind === 'food' ? 'food' : 'todo');
  return { id: sale.id, lng: sale.lng, lat: sale.lat, icon };
}

export function ExploreScreen({ mode, sales, uid, onPost, plan, filters, setFilters, location, onMust, onOpen }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const { query, day, only } = filters;
  const { here } = location;

  const hits = useMemo(() => {
    const found = searchSales(sales, query).filter(({ sale }) => {
      const mark = plan.marks[sale.id];
      if (day && !isOpenOn(sale, event, day)) return false;
      if (only === 'mine') return sale.ownerUid === uid;
      if (only === 'must') return !!mark?.must;
      if (only === 'unvisited') return mark?.visit !== 'done';
      return true;
    });
    return here ? found.sort((a, b) => metersBetween(here, a.sale) - metersBetween(here, b.sale)) : found;
  }, [sales, uid, query, day, only, plan.marks, here]);
  const selling = uid !== null && sales.some((s) => s.ownerUid === uid);

  const pins = useMemo(() => hits.map((h) => pinFor(h.sale, plan)), [hits, plan]);
  // Marking a sale shouldn't move the map, so only a new search or filter reframes it.
  const frame = useMemo(() => {
    const found = searchSales(sales, query).filter(({ sale }) => !day || isOpenOn(sale, event, day));
    const points = found.map((h) => h.sale);
    if (here) return frameFromHere(here, points, town, mapReach, townFrame(sales, town));
    return query.trim() || (day && day !== event.mainDate) ? frameAround(points, townFrame(sales, town)) : townFrame(sales, town);
    // A sale posted by someone else shouldn't move the map either.
  }, [query, day, here]);
  const away = metersToTown(here, town);
  const selected = hits.find((h) => h.sale.id === selectedId) ?? null;
  const set = (change: Partial<Filters>) => setFilters({ ...filters, ...change });
  const count = `${hits.length} ${hits.length === 1 ? 'sale' : 'sales'}`;

  return (
    <View style={styles.fill}>
      <View style={styles.header}>
        <View style={styles.headline}>
          <View style={styles.fill}>
            <Text style={[styles.title, onPost && styles.titleSmall]} role="heading" aria-level={1} numberOfLines={1}>
              {event.name}
            </Text>
            <Text style={styles.dates}>{eventDateLabel(event)}</Text>
          </View>
          {onPost && (
            <Pressable role="button" aria-label="Post a sale" onPress={onPost} style={styles.post}>
              <Icon name="plus" color={color.navy} size={18} />
              <Text style={styles.postText}>Post</Text>
            </Pressable>
          )}
        </View>
        <View style={[styles.search, typing && styles.searchOn]}>
          <Icon name="search" color={color.muted} />
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={(text) => {
              set({ query: text });
              setSelectedId(null);
            }}
            placeholder="Search items, names or streets"
            placeholderTextColor={color.muted}
            aria-label="Search items, names or streets"
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}
            returnKeyType="search"
            autoCorrect={false}
            onSubmitEditing={() => Keyboard.dismiss()}
          />
          {query !== '' && (
            <Pressable role="button" aria-label="Clear search" onPress={() => set({ query: '' })} style={styles.clear}>
              <Icon name="close" color={color.muted} size={20} />
            </Pressable>
          )}
        </View>
      </View>
      <View style={styles.filters}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {eventDates(event).map((d) => (
            <Chip key={d} label={weekday(d, 'short')} a11y={`Open ${weekday(d, 'long')}`} on={day === d} onPress={() => set({ day: day === d ? null : d })} />
          ))}
          {selling && <Chip label="My sales" on={only === 'mine'} onPress={() => set({ only: only === 'mine' ? null : 'mine' })} />}
          <Chip label="On my route" on={only === 'must'} onPress={() => set({ only: only === 'must' ? null : 'must' })} />
          <Chip label="Not visited" on={only === 'unvisited'} onPress={() => set({ only: only === 'unvisited' ? null : 'unvisited' })} />
        </ScrollView>
      </View>

      {mode === 'map' ? (
        <View style={styles.fill}>
          <TownMap pins={pins} route={null} selectedId={selected?.sale.id ?? null} onSelect={setSelectedId} frame={frame} here={here} />
          <View style={styles.count} pointerEvents="none">
            <Text style={styles.countText} aria-live="polite">
              {count}
            </Text>
            {away !== null && <Text style={styles.away}>{awayLabel(away, town)}</Text>}
          </View>
          {canLocate && (
            <Pressable role="button" aria-label="Show my location" onPress={location.locate} style={styles.locate}>
              <Icon name="locate" color={color.navy} />
            </Pressable>
          )}
          {location.problem && <Text style={styles.problem}>{location.problem}</Text>}
          {selected && (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <Pressable style={styles.fill} role="button" aria-label={`Open ${saleTitle(selected.sale)}`} onPress={() => onOpen(selected.sale.id)}>
                  <SaleText hit={selected} plan={plan} here={here} />
                </Pressable>
                <Pressable role="button" aria-label="Close" onPress={() => setSelectedId(null)} style={styles.clear}>
                  <Icon name="close" color={color.muted} size={22} />
                </Pressable>
              </View>
              <View style={styles.cardButtons}>
                <Button
                  grow
                  icon="star"
                  label={plan.marks[selected.sale.id]?.must ? 'On my route' : 'Add to my route'}
                  look={plan.marks[selected.sale.id]?.must ? 'must' : 'outline'}
                  pressed={!!plan.marks[selected.sale.id]?.must}
                  onPress={() => onMust(selected.sale.id)}
                />
                <Button grow label="Details" look="solid" onPress={() => onOpen(selected.sale.id)} />
              </View>
            </View>
          )}
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={hits}
          keyExtractor={(h) => h.sale.id}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          ListHeaderComponent={
            <View style={styles.listHead}>
              <Text style={styles.listCount} aria-live="polite">
                {count}
              </Text>
              {query === '' && (
                <View style={styles.tries}>
                  <Text style={styles.tryText}>Try</Text>
                  {TRY.map((t) => (
                    <Pressable key={t} role="button" aria-label={`Search for ${t}`} onPress={() => set({ query: t })} style={styles.try}>
                      <Text style={styles.tryLink}>{t}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            <Empty icon="search" title={query ? `Nothing matches “${query}”` : 'No sales match these filters'}>
              <Button label="Show all sales" look="solid" onPress={() => setFilters({ query: '', day: null, only: null })} />
            </Empty>
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Pressable style={styles.rowMain} role="button" onPress={() => onOpen(item.sale.id)}>
                <SaleText hit={item} plan={plan} here={here} />
              </Pressable>
              <MustButton sale={item.sale} on={!!plan.marks[item.sale.id]?.must} onPress={() => onMust(item.sale.id)} />
            </View>
          )}
        />
      )}
    </View>
  );
}

function SaleText({ hit: { sale, items }, plan, here }: { hit: SearchHit; plan: Plan; here: LngLat | null }) {
  const place = [sale.name ? sale.address : null, sale.area === town.name ? null : sale.area, here && milesLabel(metersBetween(here, sale))];
  const under = place.filter((p) => p && p !== sale.name).join(', ');
  return (
    <View style={{ gap: 2 }}>
      <View style={styles.nameLine}>
        <Text style={styles.name}>{saleTitle(sale)}</Text>
        <Status mark={plan.marks[sale.id]} />
      </View>
      {under !== '' && <Text style={styles.place}>{under}</Text>}
      <ItemLine sale={sale} hits={items} />
    </View>
  );
}

function Chip({ label, a11y, on, onPress }: { label: string; a11y?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable role="button" aria-label={a11y ?? label} aria-pressed={on} accessibilityState={{ selected: on }} onPress={onPress} hitSlop={4} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

const shadow = { boxShadow: '0 3px 12px rgba(22, 36, 74, 0.28)' };

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { backgroundColor: color.navy, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 10 },
  headline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  post: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, borderRadius: 10, backgroundColor: color.highlight },
  postText: { fontFamily: font.strong, fontSize: 16, color: color.navy },
  title: { fontFamily: font.title, fontSize: 29, lineHeight: 32, color: '#fff' },
  titleSmall: { fontSize: 25, lineHeight: 29 },
  dates: { fontFamily: font.text, fontSize: 15, color: '#D3DBEF' },
  search: { height: 50, borderRadius: 10, borderWidth: 3, borderColor: '#fff', backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingLeft: 12, gap: 8 },
  searchOn: { borderColor: color.todo },
  input: { flex: 1, minWidth: 0, height: 44, outlineWidth: 0, fontFamily: font.text, fontSize: 17, color: color.ink },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  filters: { backgroundColor: color.paper, borderBottomWidth: 1, borderBottomColor: color.line },
  chips: { paddingHorizontal: 12, paddingVertical: 8, gap: 7 },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1.5, borderColor: '#C3C9D8', justifyContent: 'center' },
  chipOn: { backgroundColor: color.navy, borderColor: color.navy },
  chipText: { fontFamily: font.strong, fontSize: 15, color: color.ink },
  count: { position: 'absolute', top: 12, left: 12, backgroundColor: color.navy, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  countText: { fontFamily: font.strong, fontSize: 15, color: '#fff' },
  away: { fontFamily: font.text, fontSize: 15, color: '#fff' },
  locate: { position: 'absolute', top: 12, right: 12, width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...shadow },
  problem: { position: 'absolute', top: 72, left: 12, right: 12, backgroundColor: '#fff', color: color.ink, fontFamily: font.text, fontSize: 15, padding: 12, borderRadius: 10, ...shadow },
  card: { position: 'absolute', left: 10, right: 10, bottom: 10, backgroundColor: '#fff', borderRadius: 16, padding: 14, gap: 12, ...shadow },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start' },
  cardButtons: { flexDirection: 'row', gap: 10 },
  list: { flex: 1, backgroundColor: color.paper },
  listHead: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, gap: 2 },
  listCount: { fontFamily: font.strong, fontSize: 16, color: color.ink },
  tries: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 },
  tryText: { fontFamily: font.text, fontSize: 16, color: color.muted },
  try: { minHeight: 40, justifyContent: 'center' },
  tryLink: { fontFamily: font.strong, fontSize: 16, color: '#1B5A94', textDecorationLine: 'underline' },
  row: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: color.line, paddingRight: 6 },
  rowMain: { flex: 1, minWidth: 0, paddingLeft: 16, paddingRight: 4, paddingVertical: 13 },
  nameLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 10 },
  name: { fontFamily: font.strong, fontSize: 18, lineHeight: 23, color: color.ink },
  place: { fontFamily: font.text, fontSize: 15, color: color.ink },
});
