import { type ReactNode } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Mark } from '../domain/plan';
import type { Sale } from '../domain/types';
import { Icon, type IconName } from './Icon';
import { color, font } from './theme';

export const saleTitle = (sale: Sale) => sale.name ?? sale.address;

type Look = 'solid' | 'outline' | 'must' | 'done' | 'back';

const looks: Record<Look, { bg: string; edge: string; ink: string }> = {
  solid: { bg: color.navy, edge: color.navy, ink: '#fff' },
  outline: { bg: color.paper, edge: '#A9B1C4', ink: color.ink },
  must: { bg: color.must, edge: color.must, ink: '#fff' },
  done: { bg: color.done, edge: color.done, ink: '#fff' },
  back: { bg: color.back, edge: color.back, ink: '#fff' },
};

interface ButtonProps {
  label: string;
  icon?: IconName;
  look?: Look;
  onPress: () => void;
  /** Set for buttons that switch something on and off. */
  pressed?: boolean;
  grow?: boolean;
}

export function Button({ label, icon, look = 'outline', onPress, pressed, grow }: ButtonProps) {
  const { bg, edge, ink } = looks[look];
  return (
    <Pressable
      onPress={onPress}
      role="button"
      aria-pressed={pressed}
      accessibilityState={{ selected: pressed }}
      style={({ pressed: down }) => [
        styles.button,
        { backgroundColor: bg, borderColor: edge, opacity: down ? 0.75 : 1 },
        grow && { flex: 1 },
      ]}
    >
      {icon && <Icon name={icon} color={ink} size={19} filled={icon === 'star' && look === 'must'} />}
      <Text style={[styles.buttonText, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

/** Opens the phone's maps app. A real link in the browser, so it can't be blocked as a pop-up. */
export function LinkButton({ label, icon, href, grow }: { label: string; icon: IconName; href: string; grow?: boolean }) {
  const web = Platform.OS === 'web' ? { href, hrefAttrs: { target: '_blank', rel: 'noreferrer' } } : null;
  return (
    <Pressable
      role="link"
      {...web}
      onPress={web ? undefined : () => void Linking.openURL(href)}
      style={[styles.button, { backgroundColor: color.navy, borderColor: color.navy }, grow && { flex: 1 }]}
    >
      <Icon name={icon} color="#fff" size={19} />
      <Text style={[styles.buttonText, { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

export function MustButton({ on, sale, onPress }: { on: boolean; sale: Sale; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      role="button"
      aria-label={`Add to my route: ${saleTitle(sale)}`}
      aria-pressed={on}
      accessibilityState={{ selected: on }}
      style={[styles.round, on && { backgroundColor: color.mustWash }]}
    >
      <Icon name="star" color={on ? color.must : '#7C86A0'} size={25} filled={on} />
    </Pressable>
  );
}

export function Status({ mark }: { mark: Mark | undefined }) {
  if (!mark?.visit) return null;
  const done = mark.visit === 'done';
  return (
    <View style={styles.status}>
      <Icon name={done ? 'check' : 'back'} color={done ? color.done : color.back} size={16} />
      <Text style={[styles.statusText, { color: done ? color.done : color.back }]}>{done ? 'Visited' : 'Come back'}</Text>
    </View>
  );
}

/** Items on one line, with search matches first and highlighted. */
export function ItemLine({ sale, hits, lines = 2 }: { sale: Sale; hits: string[]; lines?: number }) {
  const rest = sale.items.filter((i) => !hits.includes(i));
  return (
    <Text style={styles.items} numberOfLines={lines}>
      {hits.map((h) => (
        <Text key={h}>
          <Text style={styles.hit}>{h}</Text>
          {', '}
        </Text>
      ))}
      {rest.join(', ')}
    </Text>
  );
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} color={color.must} size={44} />
      <Text style={styles.emptyTitle} role="heading">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  buttonText: { fontFamily: font.strong, fontSize: 16 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontFamily: font.strong, fontSize: 14 },
  items: { fontFamily: font.text, fontSize: 15, lineHeight: 21, color: color.muted },
  hit: { fontFamily: font.strong, color: color.ink, backgroundColor: color.highlight },
  empty: { alignItems: 'center', gap: 14, paddingHorizontal: 32, paddingVertical: 48 },
  emptyTitle: { fontFamily: font.title, fontSize: 28, lineHeight: 31, color: color.ink, textAlign: 'center' },
});
