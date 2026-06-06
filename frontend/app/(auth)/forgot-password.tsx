import { useState } from 'react';
import {
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  ScrollView,
  Clipboard,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { Card } from '@/src/components/Card';
import { colors, spacing, radii } from '@/src/theme';
import { api } from '@/src/api';

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetToken, setResetToken] = useState<string | null>(null);

  const onSubmit = async () => {
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.forgotPassword(email.trim().toLowerCase());
      setResetToken(res.token);
    } catch (e: any) {
      setError(e.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const copyToken = () => {
    if (resetToken) {
      Clipboard.setString(resetToken);
      Alert.alert('Copied', 'Reset token copied to clipboard.');
    }
  };

  if (resetToken) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Go back" accessibilityRole="button">
            <Feather name="arrow-left" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.brand}>
            <View style={[styles.iconBubble, { backgroundColor: colors.warning + '33' }]}>
              <Feather name="key" size={28} color={colors.warning} />
            </View>
            <Txt variant="h2" style={{ marginTop: spacing.lg }}>Your reset token</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 6 }}>
              Copy this token and use it to set a new password. It expires in 1 hour.
            </Txt>
          </View>

          <Card style={{ marginTop: spacing.xl, backgroundColor: colors.warning + '18', borderColor: colors.warning + '44' }}>
            <Txt variant="bodySm" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>Reset Token</Txt>
            <Txt variant="bodyMd" style={{ fontFamily: 'monospace', letterSpacing: 0.5 }} testID="reset-token-value">
              {resetToken}
            </Txt>
          </Card>

          <Button
            title="Copy Token"
            variant="secondary"
            icon="copy"
            onPress={copyToken}
            fullWidth
            style={{ marginTop: spacing.md }}
            testID="copy-token-btn"
          />
          <Button
            title="Reset my password"
            onPress={() => router.push('/(auth)/reset-password')}
            fullWidth
            style={{ marginTop: spacing.sm }}
            testID="go-reset-password-btn"
          />
          <TouchableOpacity
            onPress={() => router.push('/(auth)/login')}
            style={{ marginTop: spacing.lg, alignItems: 'center' }}
          >
            <Txt variant="bodySm" color={colors.textSecondary}>Back to login</Txt>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Go back" accessibilityRole="button">
            <Feather name="arrow-left" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.brand}>
            <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
              <Feather name="lock" size={28} color={colors.primary} />
            </View>
            <Txt variant="h2" style={{ marginTop: spacing.lg }}>Forgot password?</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 6 }}>
              Enter your email and we'll generate a reset token for you.
            </Txt>
          </View>

          <View style={{ marginTop: spacing.xl }}>
            <Input
              label="Email"
              placeholder="you@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              testID="forgot-email-input"
            />
            {error ? (
              <Txt variant="bodySm" color={colors.owe} style={{ marginBottom: spacing.sm }}>
                {error}
              </Txt>
            ) : null}
            <Button
              title="Get Reset Token"
              onPress={onSubmit}
              loading={loading}
              fullWidth
              testID="forgot-submit-btn"
            />
            <TouchableOpacity
              onPress={() => router.push('/(auth)/login')}
              style={{ marginTop: spacing.lg, alignItems: 'center' }}
            >
              <Txt variant="bodySm" color={colors.textSecondary}>Back to login</Txt>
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
