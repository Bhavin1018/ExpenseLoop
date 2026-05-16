import React, { useState } from 'react';
import { TextInput, TextInputProps, View, StyleSheet } from 'react-native';
import { Txt } from './Txt';
import { colors, radii, spacing } from '@/src/theme';

export function Input({
  label,
  error,
  testID,
  ...rest
}: TextInputProps & { label?: string; error?: string; testID?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: spacing.md }}>
      {label ? (
        <Txt variant="bodySm" color={colors.textSecondary} style={{ marginBottom: 6 }}>
          {label}
        </Txt>
      ) : null}
      <TextInput
        testID={testID}
        placeholderTextColor={colors.textTertiary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          focused && { borderColor: colors.borderFocus },
          error ? { borderColor: colors.owe } : null,
        ]}
        {...rest}
      />
      {error ? (
        <Txt variant="bodySm" color={colors.owe} style={{ marginTop: 4 }}>
          {error}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.paper,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.textPrimary,
  },
});
