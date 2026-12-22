import { type ReactNode, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { addressBook, bundle } from '../data';
import { findAddress, suggestAddresses } from '../domain/addresses';
import { clock, eventDates, weekday } from '../domain/days';
import { checkDraft, type Draft, LIMITS, type Problems, saleAt } from '../domain/listing';
import type { LngLat, Sale, SaleDay } from '../domain/types';
import { PinPicker } from '../map/PinPicker';
import { whyNot } from '../state/useSales';
import { Icon } from './Icon';
import { Button } from './parts';
import { color, font } from './theme';

const { town, event } = bundle;
const usualHours = { opens: '08:00', closes: '16:00' };

export const emptyDraft: Draft = { address: '', at: null, name: '', items: '', days: [{ date: event.mainDate, ...usualHours }] };

interface Props {
  form: { editing: string | null; draft: Draft } | null;
  sales: Sale[];
  uid: string | null;
  onChange: (draft: Draft) => void;
  onPost: (draft: Draft) => Promise<void>;
  onClose: () => void;
}

export function PostSheet({ form, onClose, ...rest }: Props) {
  const [placing, setPlacing] = useState(false);
  // Android's back button leaves the pin map first, then the form.
  const back = () => (placing ? setPlacing(false) : onClose());
  return (
    <Modal visible={form !== null} animationType="slide" onRequestClose={back}>
      <SafeAreaProvider>
        {form && (
          <Form key={form.editing ?? 'new'} form={form} onClose={onClose} placing={placing} setPlacing={setPlacing} {...rest} />
        )}
      </SafeAreaProvider>
    </Modal>
  );
}

interface FormProps extends Props {
  form: NonNullable<Props['form']>;
  placing: boolean;
  setPlacing: (placing: boolean) => void;
}

function Form({ form: { editing, draft }, sales, uid, onChange, onPost, onClose, placing, setPlacing }: FormProps) {
  const [problems, setProblems] = useState<Problems>({});
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  /** Pins from address records can be off, so every new sale's pin is looked at by its seller. */
  const [checked, setChecked] = useState(editing !== null);
  const [posting, setPosting] = useState(false);
  const listed = editing ? null : saleAt(sales, draft.address);
  const taken = !!listed?.ownerUid && listed.ownerUid !== uid;
  const suggestions = choosing ? suggestAddresses(addressBook, draft.address) : [];

  const set = (change: Partial<Draft>) => {
    onChange({ ...draft, ...change });
    setProblems({});
    setFailed(null);
  };
  const pick = (address: string, at: LngLat) => {
    set({ address, at });
    setChoosing(false);
    setPosting(false);
    setPlacing(true);
  };

  const submit = () => {
    const found = checkDraft(draft, event);
    setProblems(found);
    if (Object.keys(found).length > 0) {
      setFailed('Fix the notes in red above, then try again.');
      return;
    }
    if (checked) return void send(draft);
    setPosting(true);
    setPlacing(true);
  };

  const send = async (finished: Draft) => {
    setSending(true);
    setFailed(null);
    try {
      await onPost(finished);
    } catch (error) {
      setFailed(whyNot(error));
      setSending(false);
    }
  };

  if (placing) {
    return (
      <PinStep
        address={draft.address}
        at={draft.at}
        doneLabel={posting ? 'The pin is right, post it' : 'The pin is right'}
        onBack={() => {
          setPlacing(false);
          setPosting(false);
        }}
        onDone={(at) => {
          set({ at });
          setChecked(true);
          setPlacing(false);
          setPosting(false);
          if (posting) void send({ ...draft, at });
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <Header title={editing ? 'Edit my sale' : 'Post a sale'} under={event.name} onClose={onClose} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Field label="Address" problem={problems.address ?? problems.pin}>
            {editing ? (
              <Text style={styles.fixed}>{draft.address}</Text>
            ) : (
              <TextInput
                style={styles.input}
                value={draft.address}
                onChangeText={(address) => {
                  const known = findAddress(addressBook, address);
                  set({ address, at: known && { lng: known.lng, lat: known.lat } });
                  setChoosing(true);
                  setChecked(false);
                }}
                placeholder="House number and street"
                placeholderTextColor={color.muted}
                aria-label="Address"
                autoComplete="street-address"
                autoCorrect={false}
                maxLength={LIMITS.address}
              />
            )}
            {suggestions.map((s) => (
              <Pressable key={s.address} role="button" onPress={() => pick(s.address, s)} style={styles.suggestion}>
                <Icon name="town" color={color.muted} size={18} />
                <Text style={styles.suggestionText}>{s.address}</Text>
              </Pressable>
            ))}
            {!choosing || suggestions.length === 0 ? (
              draft.address.trim() !== '' && (
                <Button
                  icon={draft.at ? 'check' : 'map'}
                  label={draft.at ? 'Check or move the pin' : 'Place the pin on the map'}
                  onPress={() => {
                    setPosting(false);
                    setPlacing(true);
                  }}
                />
              )
            ) : null}
            {taken && <Text style={styles.problem}>Someone else has already posted a sale at this address.</Text>}
            {listed && !taken && (
              <Text style={styles.help}>
                {listed.ownerUid
                  ? 'You already posted a sale here. This will replace it.'
                  : 'This address is on the village list. Your post will replace what the list says.'}
              </Text>
            )}
          </Field>

          <Field label="Days and hours" problem={problems.days}>
            <Days days={draft.days} onChange={(days) => set({ days })} />
          </Field>

          <Field label="What you're selling" problem={problems.items}>
            <TextInput
              style={[styles.input, styles.tall]}
              multiline
              value={draft.items}
              onChangeText={(items) => set({ items })}
              placeholder="Kids bikes, oak dresser, kitchen things, Lego"
              placeholderTextColor={color.muted}
              aria-label="What you're selling"
              maxLength={LIMITS.itemText}
            />
            <Text style={styles.help}>Put a comma between items. Shoppers search for these words.</Text>
          </Field>

          <Field label="Sale name (optional)" problem={problems.name}>
            <TextInput
              style={styles.input}
              value={draft.name}
              onChangeText={(name) => set({ name })}
              placeholder="Four-family garage sale"
              placeholderTextColor={color.muted}
              aria-label="Sale name, optional"
              maxLength={LIMITS.name}
            />
          </Field>

          {failed && (
            <Text role="alert" style={styles.problem}>
              {failed}
            </Text>
          )}
          {sending ? (
            <Text style={styles.sending} aria-live="polite">
              {editing ? 'Saving…' : 'Posting…'}
            </Text>
          ) : (
            !taken && <Button label={editing ? 'Save changes' : 'Post my sale'} look="solid" onPress={submit} />
          )}
          <Text style={styles.help}>Everyone can see the address and what you list. You can change it later from this phone.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

interface PinStepProps {
  address: string;
  at: LngLat | null;
  doneLabel: string;
  onBack: () => void;
  onDone: (at: LngLat) => void;
}

function PinStep({ address, at, doneLabel, onBack, onDone }: PinStepProps) {
  const [lng, lat] = town.center;
  const [center, setCenter] = useState<LngLat>(at ?? { lng, lat });
  const [touched, setTouched] = useState(at !== null);
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <Header title={at ? 'Is this your house?' : 'Place your pin'} under={address} onClose={onBack} />
      <View style={styles.fill}>
        <PinPicker
          start={center}
          zoom={at ? 17.5 : 14}
          onMove={(next) => {
            setCenter(next);
            setTouched(true);
          }}
        />
      </View>
      <View style={styles.pinFoot}>
        <Text style={styles.pinHelp}>Drag the map until the tip of the pin is on your house. Pinch to zoom in.</Text>
        {touched && <Button label={doneLabel} look="solid" onPress={() => onDone(center)} />}
      </View>
    </SafeAreaView>
  );
}

function Header({ title, under, onClose }: { title: string; under: string; onClose: () => void }) {
  return (
    <View style={styles.header}>
      <View style={styles.fill}>
        <Text style={styles.title} role="heading" aria-level={1}>
          {title}
        </Text>
        <Text style={styles.under}>{under}</Text>
      </View>
      <Pressable role="button" aria-label="Close" onPress={onClose} style={styles.close}>
        <Icon name="close" color="#fff" size={26} />
      </Pressable>
    </View>
  );
}

function Field({ label, problem, children }: { label: string; problem?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {problem && <Text style={styles.problem}>{problem}</Text>}
    </View>
  );
}

function Days({ days, onChange }: { days: SaleDay[]; onChange: (days: SaleDay[]) => void }) {
  const toggle = (date: string) => {
    if (days.some((d) => d.date === date)) return onChange(days.filter((d) => d.date !== date));
    // A second day usually has the same hours as the first.
    const { opens, closes } = days[0] ?? usualHours;
    onChange([...days, { date, opens, closes }].sort((a, b) => a.date.localeCompare(b.date)));
  };
  const change = (date: string, part: Partial<SaleDay>) => onChange(days.map((d) => (d.date === date ? { ...d, ...part } : d)));
  return (
    <>
      <View style={styles.days}>
        {eventDates(event).map((date) => {
          const on = days.some((d) => d.date === date);
          return (
            <Pressable
              key={date}
              role="button"
              aria-label={weekday(date, 'long')}
              aria-pressed={on}
              accessibilityState={{ selected: on }}
              onPress={() => toggle(date)}
              style={[styles.day, on && styles.dayOn]}
            >
              <Text style={[styles.dayText, on && { color: '#fff' }]}>{weekday(date, 'short')}</Text>
            </Pressable>
          );
        })}
      </View>
      {days.map(({ date, opens, closes }) => (
        <View key={date} style={styles.hours}>
          <Text style={styles.hoursDay}>{weekday(date, 'long')}</Text>
          <View style={styles.times}>
            <Time label={`${weekday(date, 'long')} opening time`} value={opens ?? usualHours.opens} onChange={(t) => change(date, { opens: t })} />
            <Text style={styles.to}>to</Text>
            <Time label={`${weekday(date, 'long')} closing time`} value={closes ?? usualHours.closes} onChange={(t) => change(date, { closes: t })} />
          </View>
        </View>
      ))}
    </>
  );
}

/** Half-hour steps: quicker with one thumb than a clock dial. */
function Time({ label, value, onChange }: { label: string; value: string; onChange: (time: string) => void }) {
  const [h = 0, m = 0] = value.split(':').map(Number);
  const step = (by: number) => {
    const next = Math.min(23 * 60 + 30, Math.max(0, h * 60 + m + by));
    onChange(`${String(Math.floor(next / 60)).padStart(2, '0')}:${String(next % 60).padStart(2, '0')}`);
  };
  return (
    <View style={styles.time} role="group" aria-label={label}>
      <Pressable role="button" aria-label={`${label}, earlier`} onPress={() => step(-30)} style={styles.step}>
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <Text style={styles.timeText}>{clock(value)}</Text>
      <Pressable role="button" aria-label={`${label}, later`} onPress={() => step(30)} style={styles.step}>
        <Text style={styles.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

const edge = '#A9B1C4';

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: color.navy },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 18, paddingRight: 8, paddingTop: 14, paddingBottom: 14 },
  title: { fontFamily: font.title, fontSize: 32, lineHeight: 35, color: '#fff' },
  under: { fontFamily: font.text, fontSize: 16, lineHeight: 22, color: '#D3DBEF' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1, backgroundColor: color.paper },
  body: { padding: 18, gap: 24, paddingBottom: 36 },
  field: { gap: 9 },
  label: { fontFamily: font.title, fontSize: 24, lineHeight: 28, color: color.ink },
  input: { minHeight: 50, borderWidth: 1.5, borderColor: edge, borderRadius: 10, paddingHorizontal: 12, fontFamily: font.text, fontSize: 17, color: color.ink },
  tall: { minHeight: 120, paddingVertical: 12, lineHeight: 24, textAlignVertical: 'top' },
  fixed: { fontFamily: font.strong, fontSize: 18, color: color.ink },
  help: { fontFamily: font.text, fontSize: 15, lineHeight: 21, color: color.muted },
  problem: { fontFamily: font.strong, fontSize: 16, lineHeight: 22, color: '#A3192F' },
  sending: { minHeight: 46, textAlign: 'center', textAlignVertical: 'center', fontFamily: font.strong, fontSize: 18, color: color.ink },
  suggestion: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: color.line },
  suggestionText: { fontFamily: font.strong, fontSize: 17, color: color.ink },
  days: { flexDirection: 'row', gap: 8 },
  day: { flex: 1, minHeight: 46, borderRadius: 10, borderWidth: 1.5, borderColor: edge, alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: color.navy, borderColor: color.navy },
  dayText: { fontFamily: font.strong, fontSize: 17, color: color.ink },
  hours: { gap: 4 },
  hoursDay: { fontFamily: font.strong, fontSize: 16, color: color.ink },
  times: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  to: { fontFamily: font.text, fontSize: 16, color: color.muted },
  time: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, borderColor: edge, borderRadius: 10 },
  timeText: { fontFamily: font.strong, fontSize: 16, color: color.ink },
  step: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: font.strong, fontSize: 24, lineHeight: 28, color: color.ink },
  pinFoot: { backgroundColor: color.paper, padding: 16, gap: 12 },
  pinHelp: { fontFamily: font.text, fontSize: 17, lineHeight: 23, color: color.ink },
});
