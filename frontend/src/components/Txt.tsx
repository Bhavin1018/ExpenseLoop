import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { colors, font } from '@/src/theme';

type Variant = keyof typeof font;

export function Txt({
  variant = 'bodyMd',
  color,
  style,
  children,
  ...rest
}: TextProps & { variant?: Variant; color?: string }) {
  return (
    <Text {...rest} style={[font[variant] as any, { color: color || colors.textPrimary }, style]}>
      {children}
    </Text>
  );
}

export const styles = StyleSheet.create({});
