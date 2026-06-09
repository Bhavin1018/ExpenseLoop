import { useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, Stack } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { CurrencyPicker } from '@/src/components/CurrencyPicker';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, radii, symbolOf, GROUP_COVERS } from '@/src/theme';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';

const TYPES = [
  { key: 'trip', label: 'Trip', icon: 'map' },
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'couple', label: 'Couple', icon: 'heart' },
  { key: 'office', label: 'Office', icon: 'briefcase' },
  { key: 'friends', label: 'Friends', icon: 'users' },
  { key: 'other', label: 'Other', icon: 'circle' },
];

export default function NewGroup() {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [type, setType] = useState('friends');
  const [currency, setCurrency] = useState(user?.default_currency || 'USD');
  const [cover, setCover] = useState(GROUP_COVERS[0].id);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name.trim()) return;
    setLoading(true);
    try {
      const g = await api.createGroup({ name: name.trim(), type, currency, cover_url: cover });
      router.replace({ pathname: '/groups/[id]', params: { id: g.id } });
    } catch (e: any) {
      Alert.alert('Failed', e.message || 'Could not create group');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} testID="new-group-back" style={styles.iconBtn}>
            <Feather name="x" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Txt variant="h4">New group</Txt>
          <View style={styles.iconBtn} />
        </View>

        <ScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled">
          <Input
            label="Group name"
            placeholder="e.g. Bali trip, Apartment 4B"
            value={name}
            onChangeText={setName}
            testID="new-group-name"
          />

          <Txt variant="bodySm" color={colors.textSecondary} style={{ marginBottom: 6 }}>Type</Txt>
          <View style={styles.typeGrid}>
            {TYPES.map((t) => {
              const selected = type === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => setType(t.key)}
                  style={[styles.typePill, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  testID={`new-group-type-${t.key}`}
                >
                  <Feather name={t.icon as any} size={16} color={selected ? colors.textInverse : colors.primary} />
                  <Txt variant="bodySm" color={selected ? colors.textInverse : colors.primary} style={{ marginLeft: 6, fontWeight: '600' }}>
                    {t.label}
                  </Txt>
                </TouchableOpacity>
              );
            })}
          </View>

          <Txt variant="bodySm" color={colors.textSecondary} style={{ marginBottom: 6, marginTop: spacing.md }}>Cover</Txt>
          <View style={styles.coverGrid}>
            {GROUP_COVERS.map((c) => {
              const selected = cover === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setCover(c.id)}
                  activeOpacity={0.85}
                  testID={`new-group-cover-${c.id}`}
                >
                  <LinearGradient
                    colors={c.colors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.coverSwatch, selected && styles.coverSwatchSelected]}
                  >
                    {selected ? <Feather name="check" size={18} color={colors.textInverse} /> : null}
                  </LinearGradient>
                </TouchableOpacity>
              );
            })}
          </View>

          <Txt variant="bodySm" color={colors.textSecondary} style={{ marginBottom: 6, marginTop: spacing.md }}>Currency</Txt>
          <TouchableOpacity onPress={() => setPickerOpen(true)} style={styles.currency} testID="new-group-currency">
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Txt variant="h4" style={{ width: 36 }}>{symbolOf(currency)}</Txt>
              <Txt variant="bodyLg">{currency}</Txt>
            </View>
            <Feather name="chevron-down" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <Card variant="ai" style={{ marginTop: spacing.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Feather name="info" size={16} color={colors.aiAccent} />
              <Txt variant="h4" style={{ marginLeft: 6 }}>You can add members later</Txt>
            </View>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>
              Invite teammates by email from the group page. They need an account on ExpenseLoop.
            </Txt>
          </Card>

          <Button title="Create group" onPress={submit} loading={loading} fullWidth style={{ marginTop: spacing.lg }} testID="new-group-submit" />
        </ScrollView>
      </KeyboardAvoidingView>
      <CurrencyPicker value={currency} onChange={setCurrency} open={pickerOpen} onClose={() => setPickerOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  coverGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  coverSwatch: {
    width: 56, height: 40, borderRadius: radii.md,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'transparent',
  },
  coverSwatchSelected: { borderColor: colors.textPrimary },
  typePill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.paper, marginRight: 8, marginBottom: 8,
  },
  currency: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.paper, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, paddingVertical: 14,
  },
});
