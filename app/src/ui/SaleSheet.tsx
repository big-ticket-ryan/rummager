import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View, Pressable } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { bundle } from '../data';
import { dayLines } from '../domain/days';
import { type Plan, setNote, toggleMust, toggleVisit } from '../domain/plan';
import { directionsUrl } from '../domain/route';
import { searchSales } from '../domain/search';
import type { Sale } from '../domain/types';
import { whyNot } from '../state/useSales';
import { Icon } from './Icon';
import { Button, LinkButton, saleTitle } from './parts';
import { color, font } from './theme';

interface Props {
  sale: Sale | null;
  query: string;
  plan: Plan;
  update: (change: (plan: Plan) => Plan) => void;
  onClose: () => void;
  /** Set when this phone's seller manages the sale. */
  seller: { onEdit: () => void; onTakeDown: () => Promise<void> } | null;
}

export function SaleSheet({ sale, onClose, ...rest }: Props) {
  return (
    <Modal visible={sale !== null} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>{sale && <Details key={sale.id} sale={sale} onClose={onClose} {...rest} />}</SafeAreaProvider>
    </Modal>
  );
}

function Details({ sale, query, plan, update, onClose, seller }: Props & { sale: Sale }) {
  const mark = plan.marks[sale.id];
  const hits = searchSales([sale], query)[0]?.items ?? [];
  const { town, event } = bundle;
  const area = sale.area === town.name ? '' : ` (${sale.area})`;
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} role="heading" aria-level={1}>
            {saleTitle(sale)}
          </Text>
          <Text style={styles.place}>
            {sale.name && sale.name !== sale.address ? `${sale.address}, ` : ''}
            {town.name}, {town.state}
            {area}
          </Text>
        </View>
        <Pressable role="button" aria-label="Close" onPress={onClose} style={styles.close}>
          <Icon name="close" color="#fff" size={26} />
        </Pressable>
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {seller && <SellerTools {...seller} />}
        <View style={styles.actions}>
          <Button
            grow
            icon="star"
            label={mark?.must ? 'On my route' : 'Add to my route'}
            look={mark?.must ? 'must' : 'outline'}
            pressed={!!mark?.must}
            onPress={() => update((p) => toggleMust(p, sale.id))}
          />
          <LinkButton grow icon="arrow" label="Directions" href={directionsUrl(sale)} />
        </View>
        <View style={styles.actions}>
          <Button
            grow
            icon="check"
            label="Visited"
            look={mark?.visit === 'done' ? 'done' : 'outline'}
            pressed={mark?.visit === 'done'}
            onPress={() => update((p) => toggleVisit(p, sale.id, 'done', Date.now()))}
          />
          <Button
            grow
            icon="back"
            label="Come back"
            look={mark?.visit === 'back' ? 'back' : 'outline'}
            pressed={mark?.visit === 'back'}
            onPress={() => update((p) => toggleVisit(p, sale.id, 'back', Date.now()))}
          />
        </View>

        <View>
          <Text style={styles.heading}>Open</Text>
          {dayLines(sale, event).map((line) => (
            <Text key={line} style={styles.text}>
              {line}
            </Text>
          ))}
        </View>

        <View>
          <Text style={styles.heading}>What's there</Text>
          {sale.items.map((item, i) => (
            <View key={i} style={styles.item}>
              <View style={styles.dot} />
              <Text style={[styles.text, { flexShrink: 1 }, hits.includes(item) && styles.hit]}>{item}</Text>
            </View>
          ))}
        </View>

        <View style={{ gap: 6 }}>
          <Text style={styles.heading}>My note</Text>
          <TextInput
            style={styles.note}
            multiline
            defaultValue={mark?.note ?? ''}
            onChangeText={(text) => update((p) => setNote(p, sale.id, text))}
            placeholder="Prices, sizes, what to look for"
            placeholderTextColor={color.muted}
            aria-label="My note"
          />
          <Text style={styles.small}>Only you can see this. It's saved on this phone.</Text>
        </View>

        {sale.pinAccuracy === 'street' && (
          <Text style={styles.small}>The map pin is on the right street, but may be a few houses off.</Text>
        )}
        <Text style={styles.small}>
          {sale.ownerUid ? 'Posted by the seller.' : `From the ${event.mainDate.slice(0, 4)} village sale list.`}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function SellerTools({ onEdit, onTakeDown }: NonNullable<Props['seller']>) {
  const [step, setStep] = useState<'idle' | 'sure' | 'working'>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  const takeDown = () => {
    setStep('working');
    setProblem(null);
    onTakeDown().catch((error: unknown) => {
      setProblem(whyNot(error));
      setStep('idle');
    });
  };
  return (
    <View style={styles.seller}>
      <Text style={styles.sellerText}>
        {step === 'idle' ? 'This is your sale.' : step === 'sure' ? 'Shoppers will stop seeing it. Take it down?' : 'Taking it down…'}
      </Text>
      {problem && (
        <Text role="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
      {step === 'idle' && (
        <View style={styles.sellerButtons}>
          <Button grow label="Edit" look="solid" onPress={onEdit} />
          <Button grow label="Take down" onPress={() => setStep('sure')} />
        </View>
      )}
      {step === 'sure' && (
        <View style={styles.sellerButtons}>
          <Button grow label="Keep it" onPress={() => setStep('idle')} />
          <Button grow label="Yes, take it down" look="must" onPress={takeDown} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  seller: { backgroundColor: '#FFF4D1', borderRadius: 12, padding: 14, gap: 10 },
  sellerText: { fontFamily: font.strong, fontSize: 17, color: color.ink },
  sellerButtons: { flexDirection: 'row', gap: 10 },
  problem: { fontFamily: font.strong, fontSize: 16, color: '#A3192F' },
  page: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: color.navy },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 18, paddingRight: 8, paddingTop: 14, paddingBottom: 16 },
  title: { fontFamily: font.title, fontSize: 34, lineHeight: 41, color: '#fff' },
  place: { fontFamily: font.text, fontSize: 16, lineHeight: 22, color: '#D3DBEF' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1, backgroundColor: color.paper },
  body: { padding: 18, gap: 20 },
  actions: { flexDirection: 'row', gap: 10, marginBottom: -10 },
  heading: { fontFamily: font.title, fontSize: 24, lineHeight: 30, color: color.ink, marginTop: 6 },
  text: { fontFamily: font.text, fontSize: 17, lineHeight: 25, color: color.ink },
  item: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingVertical: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.todo, transform: [{ translateY: -3 }] },
  hit: { backgroundColor: color.highlight, fontFamily: font.strong },
  note: {
    minHeight: 84,
    borderWidth: 1.5,
    borderColor: '#A9B1C4',
    borderRadius: 10,
    padding: 12,
    fontFamily: font.text,
    fontSize: 17,
    lineHeight: 24,
    color: color.ink,
    textAlignVertical: 'top',
  },
  small: { fontFamily: font.text, fontSize: 15, lineHeight: 21, color: color.muted },
});
