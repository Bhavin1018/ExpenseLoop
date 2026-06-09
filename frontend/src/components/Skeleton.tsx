import { useEffect } from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { colors, radii, spacing } from '@/src/theme';

/** A single shimmering placeholder block. */
export function Skeleton({ width, height = 16, radius = radii.sm, style }: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, []);
  const anim = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[{ width: width ?? '100%', height, borderRadius: radius, backgroundColor: colors.primarySoft }, anim, style]}
    />
  );
}

/** A card-shaped skeleton block matching the Card component footprint. */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <View style={styles.card}>
      <Skeleton width="40%" height={12} />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} width={i === lines - 1 ? '60%' : '100%'} height={16} style={{ marginTop: spacing.sm }} />
      ))}
    </View>
  );
}

/** A list of skeleton rows for list/feed screens. */
export function SkeletonList({ count = 5 }: { count?: number }) {
  return (
    <View style={{ gap: spacing.sm }}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={40} height={40} radius={20} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Skeleton width="70%" height={14} />
            <Skeleton width="40%" height={12} style={{ marginTop: spacing.xs }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.paper, borderRadius: radii.xl, padding: spacing.lg,
    borderWidth: 1, borderColor: colors.border,
  },
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.paper, borderRadius: radii.lg, padding: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
});
