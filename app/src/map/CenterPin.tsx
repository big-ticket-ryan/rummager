import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { color } from '../ui/theme';

const SIZE = 52;

/** A pin whose tip is the exact middle of the map. */
export function CenterPin() {
  return (
    <View style={[StyleSheet.absoluteFill, styles.middle]} pointerEvents="none">
      <View style={{ marginBottom: SIZE }}>
        <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24" aria-hidden>
          <Path d="M12 24s8-9 8-15a8 8 0 1 0-16 0c0 6 8 15 8 15Z" fill={color.must} stroke="#fff" strokeWidth={1.4} />
          <Circle cx={12} cy={9} r={3} fill="#fff" />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ middle: { alignItems: 'center', justifyContent: 'center' } });
