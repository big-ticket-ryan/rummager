import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { bundle, mapReach } from '../data';
import { type Plan, setFirstStop, toggleMust, toggleVisit } from '../domain/plan';
import { directionsUrl, milesLabel, minutesLabel, type Route, type RouteStop } from '../domain/route';
import { awayLabel, frameAround, frameFromHere, metersToTown, townFrame } from '../domain/frame';
import type { Pin } from '../map/style';
import { TownMap } from '../map/TownMap';
import { canLocate } from '../state/useHere';
import type { LocationState } from './ExploreScreen';
import { Icon } from './Icon';
import { Button, Empty, LinkButton, saleTitle } from './parts';
import { color, font } from './theme';

const { town, sales } = bundle;

interface Props {
  route: Route;
  plan: Plan;
  update: (change: (plan: Plan) => Plan) => void;
  location: LocationState;
  onOpen: (id: string) => void;
  onBrowse: () => void;
}

export function RouteScreen({ route, plan, update, location, onOpen, onBrowse }: Props) {
  const { stops, next, remaining } = route;
  const { here } = location;
  const [clearing, setClearing] = useState(false);

  const pins = useMemo<Pin[]>(
    () =>
      stops.map(({ sale, done }, i) => ({
        id: sale.id,
        lng: sale.lng,
        lat: sale.lat,
        icon: done ? 'done' : 'number',
        label: done ? undefined : String(i + 1),
      })),
    [stops],
  );
  const line = useMemo(() => stops.flatMap((s) => s.leg?.path ?? []), [stops]);
  // Checking off a stop keeps the map still; adding or removing one reframes it.
  const members = stops.map((s) => s.sale.id).sort().join();
  const frame = useMemo(() => {
    const points = stops.map((s) => s.sale);
    const whole = frameAround(points, townFrame(sales, town));
    if (!here) return whole;
    return metersToTown(here, town) === null ? frameAround([here, ...points], whole) : frameFromHere(here, points, town, mapReach, whole);
  }, [members, here]);

  if (stops.length === 0) {
    return (
      <View style={styles.blank}>
        <Empty icon="star" title="Star the sales you don't want to miss">
          <Text style={styles.blankText}>
            They'll show up here in the best driving order. Check them off as you go, even with no signal.
          </Text>
          <Button label="Browse sales" look="solid" onPress={onBrowse} />
        </Empty>
      </View>
    );
  }

  const away = metersToTown(here, town);
  const started = stops.some((s) => s.done);
  return (
    <View style={styles.fill}>
      <View style={styles.header}>
        <Text style={styles.title} role="heading" aria-level={1}>
          {remaining.stops === 0 ? 'All stops done' : `${remaining.stops} ${remaining.stops === 1 ? 'stop' : 'stops'} to go`}
        </Text>
        <Text style={styles.sub}>
          {remaining.seconds > 0
            ? `${milesLabel(remaining.meters)}, about ${minutesLabel(remaining.seconds)} of driving`
            : remaining.stops === 0
              ? `You visited ${stops.length} ${stops.length === 1 ? 'sale' : 'sales'}`
              : 'Star more sales to build a route'}
        </Text>
      </View>
      <View style={styles.map}>
        <TownMap pins={pins} route={line} selectedId={null} onSelect={(id) => id && onOpen(id)} frame={frame} here={here} />
        {canLocate && (
          <Pressable role="button" aria-label="Start from my location" onPress={location.locate} style={styles.locate}>
            <Icon name="locate" color={color.navy} />
          </Pressable>
        )}
      </View>
      <ScrollView style={styles.list}>
        {location.problem && <Text style={styles.problem}>{location.problem}</Text>}
        {away !== null && <Text style={styles.away}>{awayLabel(away, town)}. This route starts once you get there.</Text>}
        {stops.map((stop, i) => (
          <Stop
            key={stop.sale.id}
            stop={stop}
            number={i + 1}
            isNext={stop.sale.id === next?.id}
            canStartHere={!started && i > 0}
            onOpen={() => onOpen(stop.sale.id)}
            onCheck={() => update((p) => toggleVisit(p, stop.sale.id, 'done', Date.now()))}
            onStartHere={() => update((p) => setFirstStop(p, stop.sale.id))}
          />
        ))}
        <View style={styles.foot}>
          {plan.firstStop && !started && (
            <Button label="Use the shortest route instead" onPress={() => update((p) => setFirstStop(p, null))} />
          )}
          {clearing ? (
            <>
              <Text style={styles.footText}>Remove every stop from your route? Notes and visited marks stay.</Text>
              <View style={styles.footRow}>
                <Button grow label="Keep route" onPress={() => setClearing(false)} />
                <Button
                  grow
                  label="Remove all"
                  look="must"
                  onPress={() => {
                    setClearing(false);
                    update((p) => stops.reduce((q, s) => toggleMust(q, s.sale.id), p));
                  }}
                />
              </View>
            </>
          ) : (
            <Button label="Clear route" onPress={() => setClearing(true)} />
          )}
          <Text style={styles.footText}>
            Drive times are estimates and don't account for one-way streets or traffic. Directions opens your maps app.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

interface StopProps {
  stop: RouteStop;
  number: number;
  isNext: boolean;
  canStartHere: boolean;
  onOpen: () => void;
  onCheck: () => void;
  onStartHere: () => void;
}

function Stop({ stop: { sale, done, leg }, number, isNext, canStartHere, onOpen, onCheck, onStartHere }: StopProps) {
  return (
    <View style={[styles.stop, isNext && styles.next]}>
      <View style={styles.stopRow}>
        <View style={[styles.number, done && { backgroundColor: color.done }]}>
          {done ? <Icon name="check" color="#fff" size={18} /> : <Text style={styles.numberText}>{number}</Text>}
        </View>
        <Pressable style={styles.stopText} role="button" aria-label={`Open ${saleTitle(sale)}`} onPress={onOpen}>
          <Text style={[styles.name, done && styles.nameDone]}>{saleTitle(sale)}</Text>
          <Text style={styles.detail} numberOfLines={1}>
            {leg ? `${milesLabel(leg.meters)}, ${minutesLabel(leg.seconds)}` : done ? 'Visited' : 'Start here'}
          </Text>
        </Pressable>
        <Pressable
          role="checkbox"
          aria-checked={done}
          aria-label={`Visited ${saleTitle(sale)}`}
          accessibilityState={{ checked: done }}
          onPress={onCheck}
          style={styles.checkArea}
        >
          <View style={[styles.check, done && { backgroundColor: color.done, borderColor: color.done }]}>
            {done && <Icon name="check" color="#fff" size={20} />}
          </View>
        </Pressable>
      </View>
      {isNext && (
        <View style={styles.nextButtons}>
          <LinkButton grow icon="arrow" label="Directions" href={directionsUrl(sale)} />
          <Button grow icon="check" label="Visited" onPress={onCheck} />
        </View>
      )}
      {!isNext && canStartHere && !done && (
        <Pressable role="button" aria-label={`Start at ${saleTitle(sale)}`} onPress={onStartHere} style={styles.startHere}>
          <Text style={styles.startText}>Start here instead</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  blank: { flex: 1, backgroundColor: color.paper, justifyContent: 'center' },
  blankText: { fontFamily: font.text, fontSize: 17, lineHeight: 25, color: color.muted, textAlign: 'center' },
  header: { backgroundColor: color.navy, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  title: { fontFamily: font.title, fontSize: 31, lineHeight: 38, color: '#fff' },
  sub: { fontFamily: font.text, fontSize: 16, color: '#D3DBEF' },
  map: { height: '40%', backgroundColor: color.wash },
  away: { fontFamily: font.text, fontSize: 16, lineHeight: 22, color: color.ink, paddingHorizontal: 16, paddingTop: 12 },
  locate: { position: 'absolute', top: 12, right: 12, width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 12px rgba(22, 36, 74, 0.28)' },
  list: { flex: 1, backgroundColor: color.paper },
  problem: { fontFamily: font.text, fontSize: 15, color: color.ink, padding: 14 },
  stop: { paddingLeft: 14, paddingRight: 6, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.line },
  next: { backgroundColor: color.mustWash, paddingBottom: 14 },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  number: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.must, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontFamily: font.strong, fontSize: 16, color: '#fff' },
  stopText: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center' },
  name: { fontFamily: font.strong, fontSize: 18, lineHeight: 23, color: color.ink },
  nameDone: { color: color.muted, textDecorationLine: 'line-through' },
  detail: { fontFamily: font.text, fontSize: 15, color: color.muted },
  checkArea: { width: 52, height: 48, alignItems: 'center', justifyContent: 'center' },
  check: { width: 30, height: 30, borderRadius: 8, borderWidth: 2, borderColor: '#7C86A0', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  nextButtons: { flexDirection: 'row', gap: 10, paddingTop: 8, paddingRight: 8 },
  startHere: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start', marginLeft: 44 },
  startText: { fontFamily: font.strong, fontSize: 15, color: '#1B5A94', textDecorationLine: 'underline' },
  foot: { padding: 16, gap: 12 },
  footRow: { flexDirection: 'row', gap: 10 },
  footText: { fontFamily: font.text, fontSize: 15, lineHeight: 21, color: color.muted },
});
