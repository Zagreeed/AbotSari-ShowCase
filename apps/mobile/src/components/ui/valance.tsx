import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { theme } from '@/theme/tokens';

/**
 * How many `size`-wide pieces cover a row, and how far left the first one starts so the row is
 * centred: both ends cut by the same amount, instead of a whole piece on the left and a stub on
 * the right. Measured from the row itself; the window width stands in until it is laid out.
 */
function useCentredRow(size: number) {
  const window = useWindowDimensions().width;
  const [measured, setMeasured] = useState(0);
  const width = measured || window;
  const count = Math.ceil(width / size) + 1;
  return {
    count,
    offset: (width - count * size) / 2,
    onLayout: (w: number) => setMeasured((was) => (was === w ? was : w)),
  };
}

/**
 * The scalloped edge of a tindahan awning under a sign: a row of half discs in the sign's colour.
 * `classes` cycles one fill per scallop (the shared two-colour awning on Welcome); `size` is the
 * disc's diameter. Decorative, so it is hidden from assistive tech.
 */
export function Valance({
  className = 'bg-action-shopper',
  classes,
  size = theme.space[4],
}: {
  className?: string;
  classes?: readonly string[];
  size?: number;
}) {
  const fills = classes ?? [className];
  const row = useCentredRow(size);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => row.onLayout(e.nativeEvent.layout.width)}
      className="flex-row overflow-hidden"
      style={{ height: size / 2 }}
    >
      {Array.from({ length: row.count }, (_, i) => (
        <View
          key={i}
          className={`rounded-pill ${fills[i % fills.length]}`}
          style={{
            width: size,
            height: size,
            marginTop: -size / 2,
            marginLeft: i ? 0 : row.offset,
          }}
        />
      ))}
    </View>
  );
}

/**
 * A striped awning with its scalloped edge. Each stripe is one scallop wide and the same colour as
 * the scallop under it, so every stripe ends in its own tail, centred on it.
 */
export function Awning({
  classes,
  size,
  height,
}: {
  classes: readonly string[];
  size: number;
  height: number;
}) {
  const row = useCentredRow(size);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        onLayout={(e) => row.onLayout(e.nativeEvent.layout.width)}
        className="flex-row overflow-hidden"
        style={{ height }}
      >
        {Array.from({ length: row.count }, (_, i) => (
          <View
            key={i}
            className={classes[i % classes.length]}
            style={{ width: size, marginLeft: i ? 0 : row.offset }}
          />
        ))}
      </View>
      <Valance classes={classes} size={size} />
    </View>
  );
}
