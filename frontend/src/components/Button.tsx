import React from 'react';
import { TouchableOpacity, ActivityIndicator, StyleSheet, View, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Txt } from './Txt';
import { colors, radii, spacing } from '@/src/theme';

type Props = {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  testID?: string;
  style?: ViewStyle;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  testID,
  style,
  icon,
  fullWidth,
  size = 'md',
}: Props) {
  const bgMap = {
    primary: colors.primary,
    secondary: colors.primarySoft,
    ghost: 'transparent',
    danger: colors.owe,
  } as const;
  const textColor =
    variant === 'primary' || variant === 'danger'
      ? colors.textInverse
      : variant === 'secondary'
      ? colors.primary
      : colors.textPrimary;

  const pad =
    size === 'lg'
      ? { paddingVertical: 18, paddingHorizontal: 28 }
      : size === 'sm'
      ? { paddingVertical: 10, paddingHorizontal: 16 }
      : { paddingVertical: 14, paddingHorizontal: 24 };

  return (
    <TouchableOpacity
      testID={testID}
      onPress={() => {
        if (disabled || loading) return;
        try { Haptics.selectionAsync(); } catch {}
        onPress && onPress();
      }}
      activeOpacity={0.85}
      disabled={disabled || loading}
      style={[
        styles.base,
        pad,
        { backgroundColor: bgMap[variant], opacity: disabled ? 0.5 : 1 },
        fullWidth && { alignSelf: 'stretch' },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <View style={styles.row}>
          {icon ? <View style={{ marginRight: spacing.xs }}>{icon}</View> : null}
          <Txt variant="bodyLg" color={textColor} style={{ fontWeight: '600' }}>
            {title}
          </Txt>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
});
