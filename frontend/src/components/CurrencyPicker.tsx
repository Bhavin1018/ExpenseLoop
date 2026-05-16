import React from 'react';
import { View, FlatList, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Txt } from './Txt';
import { Button } from './Button';
import { CURRENCIES, colors, radii, spacing } from '@/src/theme';

export function CurrencyPicker({
  value,
  onChange,
  open,
  onClose,
}: {
  value: string;
  onChange: (code: string) => void;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Txt variant="h3" style={{ marginBottom: spacing.md }}>Select currency</Txt>
          <FlatList
            data={CURRENCIES}
            keyExtractor={(c) => c.code}
            renderItem={({ item }) => {
              const selected = item.code === value;
              return (
                <TouchableOpacity
                  testID={`currency-option-${item.code}`}
                  onPress={() => {
                    onChange(item.code);
                    onClose();
                  }}
                  style={[styles.row, selected && { backgroundColor: colors.primarySoft }]}
                >
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                    <Txt variant="h4" style={{ width: 44 }}>{item.symbol}</Txt>
                    <View>
                      <Txt variant="bodyLg" style={{ fontWeight: '600' }}>{item.code}</Txt>
                      <Txt variant="bodySm" color={colors.textSecondary}>{item.name}</Txt>
                    </View>
                  </View>
                  {selected ? <Feather name="check" size={20} color={colors.primary} /> : null}
                </TouchableOpacity>
              );
            }}
          />
          <Button title="Close" variant="secondary" onPress={onClose} fullWidth style={{ marginTop: spacing.sm }} testID="currency-close-btn" />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(17,24,18,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radii.xl2,
    borderTopRightRadius: radii.xl2,
    padding: spacing.lg,
    maxHeight: '80%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: radii.md,
  },
});
