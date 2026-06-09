import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { storage } from '@/src/utils/storage';
import { registerForPush } from '@/src/push';
import { Txt } from '@/src/components/Txt';
import { Button } from '@/src/components/Button';
import { colors, spacing, radii } from '@/src/theme';

const SLIDES = [
  {
    icon: 'users',
    title: 'Group anything',
    body: 'Trips, roommates, couples, office lunches — ExpenseLoop adapts to every shared-money moment.',
    bg: colors.primarySoft,
    fg: colors.primary,
  },
  {
    icon: 'plus-circle',
    title: 'Add an expense in seconds',
    body: 'Pick a category, split equally, exactly or by percentage. We do the math (and the rounding).',
    bg: '#FFF0EA',
    fg: colors.owe,
  },
  {
    icon: 'zap',
    title: 'Get AI insights you’ll actually use',
    body: '“You spent 31% more on dining” — Claude summarizes your spend monthly across every group.',
    bg: colors.aiAccentSoft,
    fg: colors.aiAccent,
  },
];

export default function Onboarding() {
  const router = useRouter();
  const [idx, setIdx] = useState(0);
  const ref = useRef<ScrollView | null>(null);
  const { width } = Dimensions.get('window');

  const finish = async () => {
    await storage.setItem('onboarding_done', true);
    // Ask for notification permission once, right after onboarding (best-effort).
    const asked = await storage.getItem('push_optin_asked', false);
    if (!asked) {
      await storage.setItem('push_optin_asked', true);
      registerForPush().catch(() => {});
    }
    router.replace('/(tabs)');
  };

  const next = async () => {
    if (idx < SLIDES.length - 1) {
      ref.current?.scrollTo({ x: (idx + 1) * width, animated: true });
      setIdx(idx + 1);
    } else {
      await finish();
    }
  };

  const skip = async () => {
    await finish();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <View />
        <TouchableOpacity onPress={skip} testID="onboarding-skip">
          <Txt color={colors.textSecondary}>Skip</Txt>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          setIdx(i);
        }}
        style={{ flex: 1 }}
      >
        {SLIDES.map((s, i) => (
          <View key={i} style={[styles.slide, { width }]} testID={`onboarding-slide-${i}`}>
            <View style={[styles.iconHero, { backgroundColor: s.bg }]}>
              <Feather name={s.icon as any} size={56} color={s.fg} />
            </View>
            <Txt variant="h1" style={{ marginTop: spacing.xl, textAlign: 'center' }}>{s.title}</Txt>
            <Txt variant="bodyLg" color={colors.textSecondary} style={{ marginTop: spacing.sm, textAlign: 'center', paddingHorizontal: spacing.lg }}>
              {s.body}
            </Txt>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {SLIDES.map((_, i) => (
          <View key={i} style={[styles.dot, i === idx && styles.dotActive]} />
        ))}
      </View>

      <View style={{ padding: spacing.lg }}>
        <Button
          title={idx === SLIDES.length - 1 ? "Let's go" : 'Next'}
          onPress={next}
          fullWidth
          testID="onboarding-next"
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing.lg },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  iconHero: {
    width: 160, height: 160, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center',
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 28, backgroundColor: colors.primary },
});
