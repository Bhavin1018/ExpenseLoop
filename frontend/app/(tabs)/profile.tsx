import { useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { Avatar } from '@/src/components/Avatar';
import { Button } from '@/src/components/Button';
import { CurrencyPicker } from '@/src/components/CurrencyPicker';
import { colors, spacing, radii, symbolOf } from '@/src/theme';
import { useAuth } from '@/src/auth';
import { api } from '@/src/api';

export default function ProfileScreen() {
  const { user, logout, setUser } = useAuth();
  const router = useRouter();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const changeCurrency = async (code: string) => {
    try {
      const u = await api.updateMe({ default_currency: code });
      setUser(u);
    } catch (e: any) {
      Alert.alert('Could not update', e.message || 'Unknown error');
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This will permanently delete your account and remove you from all groups. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            try {
              await api.deleteAccount();
              await logout();
              router.replace('/(auth)/login');
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Could not delete account. Please try again.');
            } finally {
              setDeletingAccount(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <Txt variant="h2">You</Txt>

        <Card variant="elevated" style={styles.userCard}>
          <Avatar name={user?.name || '?'} color={user?.avatar_color} size={64} />
          <View style={{ marginLeft: spacing.md, flex: 1 }}>
            <Txt variant="h3" testID="profile-name">{user?.name}</Txt>
            <Txt variant="bodySm" color={colors.textSecondary}>{user?.email}</Txt>
          </View>
        </Card>

        <View style={styles.section}>
          <Txt variant="overline" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>Preferences</Txt>
          <Card>
            <TouchableOpacity
              style={styles.row}
              onPress={() => setPickerOpen(true)}
              testID="profile-currency-row"
            >
              <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
                <Feather name="globe" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Txt variant="bodyLg">Default currency</Txt>
                <Txt variant="bodySm" color={colors.textSecondary}>
                  {symbolOf(user?.default_currency || 'USD')} {user?.default_currency || 'USD'}
                </Txt>
              </View>
              <Feather name="chevron-right" size={20} color={colors.textTertiary} />
            </TouchableOpacity>
          </Card>
        </View>

        <View style={styles.section}>
          <Txt variant="overline" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>Legal</Txt>
          <Card>
            <TouchableOpacity
              style={styles.row}
              onPress={() => router.push('/legal/terms')}
              testID="profile-terms-row"
            >
              <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
                <Feather name="file-text" size={18} color={colors.primary} />
              </View>
              <Txt variant="bodyLg" style={{ flex: 1, marginLeft: spacing.md }}>Terms of Service</Txt>
              <Feather name="chevron-right" size={20} color={colors.textTertiary} />
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.row}
              onPress={() => router.push('/legal/privacy')}
              testID="profile-privacy-row"
            >
              <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
                <Feather name="shield" size={18} color={colors.primary} />
              </View>
              <Txt variant="bodyLg" style={{ flex: 1, marginLeft: spacing.md }}>Privacy Policy</Txt>
              <Feather name="chevron-right" size={20} color={colors.textTertiary} />
            </TouchableOpacity>
          </Card>
        </View>

        <View style={styles.section}>
          <Button
            title="Log out"
            variant="secondary"
            onPress={async () => {
              await logout();
              router.replace('/(auth)/login');
            }}
            fullWidth
            testID="profile-logout-btn"
          />
        </View>

        <View style={[styles.section, { marginTop: spacing.sm }]}>
          <Button
            title="Delete Account"
            variant="danger"
            onPress={handleDeleteAccount}
            loading={deletingAccount}
            fullWidth
            testID="profile-delete-account-btn"
          />
        </View>

        <Txt variant="bodySm" color={colors.textTertiary} style={{ marginTop: spacing.lg, textAlign: 'center' }}>
          ExpenseLoop · v1.0 · Made for shared finance
        </Txt>
      </ScrollView>
      <CurrencyPicker
        value={user?.default_currency || 'USD'}
        onChange={changeCurrency}
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  userCard: { marginTop: spacing.md, flexDirection: 'row', alignItems: 'center' },
  section: { marginTop: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.xs },
  iconBubble: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
});
