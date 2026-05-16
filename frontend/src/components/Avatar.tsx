import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Txt } from './Txt';
import { colors, radii } from '@/src/theme';

export function Avatar({ name, color, size = 40 }: { name: string; color?: string; size?: number }) {
  const initials = (name || '?')
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <View
      style={[
        styles.box,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color || colors.primary },
      ]}
    >
      <Txt variant="bodyMd" color={colors.textInverse} style={{ fontWeight: '700' }}>
        {initials}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
});
