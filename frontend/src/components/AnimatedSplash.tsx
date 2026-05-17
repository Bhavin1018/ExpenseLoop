import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
  Easing,
} from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import { Txt } from './Txt';
import { colors, spacing } from '@/src/theme';

export function AnimatedSplash({ onDone }: { onDone?: () => void }) {
  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0);
  const wordmark = useSharedValue(0);
  const ring = useSharedValue(0);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 400, easing: Easing.out(Easing.cubic) });
    scale.value = withSequence(
      withTiming(1.08, { duration: 520, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 220, easing: Easing.inOut(Easing.cubic) })
    );
    ring.value = withDelay(120, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
    wordmark.value = withDelay(500, withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) }));
    if (onDone) setTimeout(onDone, 1500);
  }, []);

  const logo = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 1 - ring.value,
    transform: [{ scale: 1 + ring.value * 1.2 }],
  }));
  const text = useAnimatedStyle(() => ({
    opacity: wordmark.value,
    transform: [{ translateY: (1 - wordmark.value) * 12 }],
  }));

  return (
    <View style={styles.root} testID="animated-splash">
      <View style={styles.center}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View style={[styles.logo, logo]}>
          <Feather name="refresh-cw" size={36} color={colors.textInverse} />
        </Animated.View>
        <Animated.View style={[{ marginTop: spacing.lg, alignItems: 'center' }, text]}>
          <Txt variant="h2" style={{ letterSpacing: -0.5 }}>ExpenseLoop</Txt>
          <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: 4 }}>
            Split smarter · Settle calmer
          </Txt>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center' },
  logo: {
    width: 84, height: 84, borderRadius: 26, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  ring: {
    position: 'absolute', width: 84, height: 84, borderRadius: 999,
    borderWidth: 2, borderColor: colors.aiAccent,
  },
});
