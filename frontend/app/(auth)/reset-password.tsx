import { useState } from 'react';
import {
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { colors, spacing, radii } from '@/src/theme';
import { api } from '@/src/api';

export default function ResetPassword() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async () => {
    if (!token.trim()) {
      setError('Please enter your reset token.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.resetPassword(token.trim(), password);
      Alert.alert('Password updated', 'Your password has been reset successfully. Please sign in.', [
        { text: 'Sign in', onPress: () => router.replace('/(auth)/login') },
      ]);
    } catch (e: any) {
      setError(e.message || 'Failed to reset password. Check your token and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Go back" accessibilityRole="button">
            <Feather name="arrow-left" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.brand}>
            <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
              <Feather name="shield" size={28} color={colors.primary} />
            </View>
            <Txt variant="h2" style={{ marginTop: spacing.lg }}>Reset password</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 6 }}>
              Enter the token from the previous step and choose a new password.
            </Txt>
          </View>

          <View style={{ marginTop: spacing.xl }}>
            <Input
              label="Reset Token"
              placeholder="Paste your reset token here"
              autoCapitalize="none"
              autoCorrect={false}
              value={token}
              onChangeText={setToken}
              testID="reset-token-input"
            />
            <Input
              label="New Password"
              placeholder="At least 8 characters"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              testID="reset-password-input"
            />
            <Input
              label="Confirm Password"
              placeholder="Re-enter new password"
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              testID="reset-confirm-input"
            />
            {error ? (
              <Txt variant="bodySm" color={colors.owe} style={{ marginBottom: spacing.sm }}>
                {error}
              </Txt>
            ) : null}
            <Button
              title="Set New Password"
              onPress={onSubmit}
              loading={loading}
              fullWidth
              testID="reset-submit-btn"
            />
            <TouchableOpacity
              onPress={() => router.push('/(auth)/forgot-password')}
              style={{ marginTop: spacing.lg, alignItems: 'center' }}
            >
              <Txt variant="bodySm" color={colors.textSecondary}>Need a new token?</Txt>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, padding: spacing.lg, justifyContent: 'center' },
  brand: { alignItems: 'flex-start' },
  backBtn: { marginBottom: spacing.md },
  iconBubble: {
    width: 56,
    height: 56,
    borderRadius: radii.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
