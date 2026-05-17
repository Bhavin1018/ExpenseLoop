import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import { Txt } from './Txt';
import { colors, spacing } from '@/src/theme';

/**
 * Calm, gentle launch animation (~2.4s total):
 *  - 0.0–0.9s: logo gently breathes in (scale 0.78 → 1.0, opacity 0 → 1)
 *  - 0.4–1.6s: ring expands and fades like a slow ripple
 *  - 0.9–1.6s: wordmark rises with sub-pixel ease
 *  - 1.6–2.4s: idle breathing on the mark (very subtle)
 */
export function AnimatedSplash({ onDone }: { onDone?: () => void }) {
  const scale = useSharedValue(0.78);
  const opacity = useSharedValue(0);
  const wordmark = useSharedValue(0);
  const tagline = useSharedValue(0);
  const ring = useSharedValue(0);
  const breath = useSharedValue(1);

  useEffect(() => {
    const slow = Easing.bezier(0.22, 0.61, 0.36, 1);   // gentle out-cubic-ish
    const calm = Easing.bezier(0.4, 0, 0.2, 1);        // material standard

    // Logo gently breathes in
    opacity.value = withTiming(1, { duration: 900, easing: slow });
    scale.value = withTiming(1, { duration: 900, easing: slow });

    // Ring slowly expands like a ripple
    ring.value = withDelay(380, withTiming(1, { duration: 1200, easing: slow }));

    // Wordmark + tagline rise sequentially
    wordmark.value = withDelay(900, withTiming(1, { duration: 700, easing: calm }));
    tagline.value = withDelay(1250, withTiming(1, { duration: 700, easing: calm }));

    // Subtle ongoing breathing on the mark
    breath.value = withDelay(
      1700,
      withRepeat(withTiming(1.025, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true)
    );

    if (onDone) {
      const t = setTimeout(onDone, 2400);
      return () => clearTimeout(t);
    }
  }, []);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value * breath.value }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: (1 - ring.value) * 0.6,
    transform: [{ scale: 1 + ring.value * 1.6 }],
  }));
  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmark.value,
    transform: [{ translateY: (1 - wordmark.value) * 14 }],
  }));
  const taglineStyle = useAnimatedStyle(() => ({
    opacity: tagline.value * 0.85,
    transform: [{ translateY: (1 - tagline.value) * 10 }],
  }));

  return (
    <View style={styles.root} testID="animated-splash">
      <View style={styles.center}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View style={[styles.logo, logoStyle]}>
          <Feather name="refresh-cw" size={32} color={colors.textInverse} />
        </Animated.View>
        <Animated.View style={[{ marginTop: spacing.lg, alignItems: 'center' }, wordmarkStyle]}>
          <Txt variant="h2" style={{ letterSpacing: -0.5 }}>ExpenseLoop</Txt>
        </Animated.View>
        <Animated.View style={[{ alignItems: 'center', marginTop: 6 }, taglineStyle]}>
          <Txt variant="bodySm" color={colors.textSecondary}>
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
    borderWidth: 1.5, borderColor: colors.aiAccent,
  },
});
