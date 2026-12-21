import Svg, { Path } from 'react-native-svg';

const paths = {
  map: 'M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Zm0 0v14m6-12v14',
  list: 'M8.5 6h12m-12 6h12m-12 6h12M4 6h.01M4 12h.01M4 18h.01',
  route: 'M6 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM18 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-9.5 8.5H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h3.5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm4.8-1.7L20 20',
  close: 'M6 6l12 12M18 6 6 18',
  star: 'M12 3.5l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 17l-5.4 3 1.2-6-4.5-4.2 6.1-.7L12 3.5Z',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5 10 17.5 19.5 7',
  back: 'M4.5 5v5h5M5 10a8 8 0 1 1-.6 5',
  arrow: 'M20.5 3.5 3.5 10.5l7 3 3 7 7-17Z',
  locate: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2.5v3m0 13v3m9.5-9.5h-3m-13 0h-3',
  town: 'M4 20V10l8-6 8 6v10M9 20v-6h6v6',
  flag: 'M5.5 21V4m0 0h12l-2.5 4 2.5 4h-12',
} as const;

export type IconName = keyof typeof paths;

interface Props {
  name: IconName;
  color: string;
  size?: number;
  filled?: boolean;
}

export function Icon({ name, color, size = 22, filled = false }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path
        d={paths[name]}
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
