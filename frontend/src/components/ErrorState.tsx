import { View, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Button } from '@/src/components/Button';
import { colors, spacing, radii } from '@/src/theme';

/** A friendly inline error with a retry action, for failed data loads. */
export function ErrorState({
  title = "Couldn't load",
  message = 'Something went wrong. Check your connection and try again.',
  onRetry,
  testID,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  testID?: string;
}) {
  return (
    <View style={styles.container} testID={testID}>
      <View style={styles.iconBubble}>
        <Feather name="wifi-off" size={24} color={colors.owe} />
      </View>
      <Txt variant="h4" style={{ marginTop: spacing.md, textAlign: 'center' }}>{title}</Txt>
      <Txt variant="bodyMd" color={colors.textSecondary} style={{ textAlign: 'center', marginTop: 4 }}>
        {message}
      </Txt>
      {onRetry ? (
        <Button title="Try again" variant="secondary" onPress={onRetry} style={{ marginTop: spacing.lg }} testID={testID ? `${testID}-retry` : undefined} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  iconBubble: {
    width: 56, height: 56, borderRadius: radii.pill, backgroundColor: colors.owe + '18',
    alignItems: 'center', justifyContent: 'center',
  },
});
