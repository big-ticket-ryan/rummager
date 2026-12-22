import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { bundle, roadNetwork } from './src/data';
import { metersToTown } from './src/domain/frame';
import { type Draft, draftFrom } from './src/domain/listing';
import { toggleMust, type Plan } from './src/domain/plan';
import { planRoute } from './src/domain/route';
import { useHere } from './src/state/useHere';
import { usePlan } from './src/state/usePlan';
import { useSales } from './src/state/useSales';
import { ExploreScreen, type Filters } from './src/ui/ExploreScreen';
import { Icon, type IconName } from './src/ui/Icon';
import { emptyDraft, PostSheet } from './src/ui/PostSheet';
import { RouteScreen } from './src/ui/RouteScreen';
import { SaleSheet } from './src/ui/SaleSheet';
import { color, font } from './src/ui/theme';

type Tab = 'map' | 'list' | 'route';

export default function App() {
  const [fontsReady, fontError] = useFonts({
    'Barlow-Medium': require('@expo-google-fonts/barlow/500Medium/Barlow_500Medium.ttf'),
    'Barlow-SemiBold': require('@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.ttf'),
    'BarlowCondensed-Bold': require('@expo-google-fonts/barlow-condensed/700Bold/BarlowCondensed_700Bold.ttf'),
  });
  const { plan, update, ready, saveFailed } = usePlan(bundle.event.id);
  if ((!fontsReady && !fontError) || !ready) return <View style={styles.loading} />;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Home plan={plan} update={update} saveFailed={saveFailed} />
    </SafeAreaProvider>
  );
}

interface HomeProps {
  plan: Plan;
  update: (change: (plan: Plan) => Plan) => void;
  saveFailed: boolean;
}

function Home({ plan, update, saveFailed }: HomeProps) {
  const [tab, setTab] = useState<Tab>('map');
  const [filters, setFilters] = useState<Filters>({ query: '', day: null, only: null });
  const [openId, setOpenId] = useState<string | null>(null);
  const { here, problem, locate } = useHere();
  const { sales, uid, canPost, post, takeDown } = useSales();
  // Kept here so closing the form doesn't lose what the seller typed.
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [form, setForm] = useState<{ editing: string | null; draft: Draft } | null>(null);
  // The bundled roads only cover the town, so a route can't start from farther away.
  const start = metersToTown(here, bundle.town) === null ? here : null;
  const route = useMemo(() => planRoute(sales, plan, roadNetwork, start), [sales, plan, start]);
  const open = sales.find((s) => s.id === openId) ?? null;

  // Android's back button returns to the map before it leaves the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab === 'map') return false;
      setTab('map');
      return true;
    });
    return () => sub.remove();
  }, [tab]);

  const onMust = (id: string) => update((p) => toggleMust(p, id));
  const location = { here, problem, locate };

  return (
    <View style={styles.page}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        {tab === 'route' ? (
          <RouteScreen route={route} plan={plan} update={update} location={location} onOpen={setOpenId} onBrowse={() => setTab('list')} />
        ) : (
          <ExploreScreen
            mode={tab}
            sales={sales}
            uid={uid}
            onPost={canPost ? () => setForm({ editing: null, draft }) : undefined}
            plan={plan}
            filters={filters}
            setFilters={setFilters}
            location={location}
            onMust={onMust}
            onOpen={setOpenId}
          />
        )}
        {saveFailed && (
          <Text role="alert" style={styles.alert}>
            Your last change wasn't saved. Free up some storage on this phone.
          </Text>
        )}
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={styles.tabs} role="tablist">
        <TabButton name="Map" icon="map" on={tab === 'map'} onPress={() => setTab('map')} />
        <TabButton name="List" icon="list" on={tab === 'list'} onPress={() => setTab('list')} />
        <TabButton
          name="My route"
          icon="route"
          count={route.remaining.stops}
          on={tab === 'route'}
          onPress={() => setTab('route')}
        />
      </SafeAreaView>
      <SaleSheet
        sale={open}
        query={filters.query}
        plan={plan}
        update={update}
        onClose={() => setOpenId(null)}
        seller={
          open && uid && open.ownerUid === uid
            ? {
                onEdit: () => {
                  setOpenId(null);
                  setForm({ editing: open.id, draft: draftFrom(open) });
                },
                onTakeDown: () => takeDown(open.id),
              }
            : null
        }
      />
      <PostSheet
        form={form}
        sales={sales}
        uid={uid}
        onChange={(next) => {
          setForm((f) => f && { ...f, draft: next });
          if (!form?.editing) setDraft(next);
        }}
        onPost={async (finished) => {
          const id = await post(finished);
          if (!form?.editing) setDraft(emptyDraft);
          setForm(null);
          setFilters({ query: '', day: null, only: null });
          setOpenId(id);
        }}
        onClose={() => setForm(null)}
      />
    </View>
  );
}

interface TabProps {
  name: string;
  icon: IconName;
  on: boolean;
  count?: number;
  onPress: () => void;
}

function TabButton({ name, icon, on, count = 0, onPress }: TabProps) {
  const ink = on ? color.navy : color.muted;
  return (
    <Pressable
      role="tab"
      aria-selected={on}
      aria-label={count > 0 ? `${name}, ${count} stops left` : name}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={styles.tab}
    >
      {/* The key redraws the highlight on each switch: Android squares its corners when only the color changes. */}
      <View key={on ? 'on' : 'off'} style={[styles.tabIcon, on && { backgroundColor: '#DFE5F3' }]}>
        <Icon name={icon} color={ink} size={23} />
        {count > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{count}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.tabText, { color: ink }]}>{name}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: color.navy },
  page: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: color.paper },
  screen: { flex: 1, backgroundColor: color.navy },
  alert: { backgroundColor: '#A3192F', color: '#fff', fontFamily: font.strong, fontSize: 15, padding: 12 },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: color.line, backgroundColor: color.paper },
  tab: { flex: 1, alignItems: 'center', paddingTop: 7, paddingBottom: 8, gap: 2 },
  tabIcon: { paddingHorizontal: 18, paddingVertical: 4, borderRadius: 16 },
  tabText: { fontFamily: font.strong, fontSize: 14 },
  badge: {
    position: 'absolute',
    top: -3,
    right: 3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: color.must,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontFamily: font.strong, fontSize: 13, lineHeight: 16 },
});
