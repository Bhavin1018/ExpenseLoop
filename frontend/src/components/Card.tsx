import React from 'react';
import { View, ViewProps, StyleSheet } from 'react-native';
import { colors, radii, spacing } from '@/src/theme';

export function Card({
  variant = 'default',
  style,
  children,
  ...rest
}: ViewProps & { variant?: 'default' | 'elevated' | 'ai' }) {
  const base = [styles.base];
  if (variant === 'elevated') base.push(styles.elevated as any);
  if (variant === 'ai') base.push(styles.ai as any);
  return (
    <View {...rest} style={[base, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.paper,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  elevated: {
    borderWidth: 0,
    shadowColor: '#111812',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  ai: {
    backgroundColor: '#FDF8F3',
    borderColor: 'rgba(212,163,115,0.25)',
  },
});
