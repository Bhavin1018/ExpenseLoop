import { useState } from 'react';
import {
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  ScrollView,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { colors, spacing } from '@/src/theme';
import { useAuth } from '@/src/auth';

export default function Login() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async () => {
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      Keyboard.dismiss();
      await login(email.trim(), password);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError(e.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Feather name="refresh-cw" size={28} color={colors.textInverse} />
            </View>
            <Txt variant="h1" style={{ marginTop: spacing.lg }}>Welcome back</Txt>
            <Txt variant="bodyLg" color={colors.textSecondary} style={{ marginTop: 6 }}>
              Sign in to keep your money flowing.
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
              testID="login-email-input"
            />
            <Input
              label="Password"
              placeholder="••••••••"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              testID="login-password-input"
            />
            {error ? (
              <Txt variant="bodySm" color={colors.owe} style={{ marginBottom: spacing.sm }} testID="login-error">
                {error}
              </Txt>
            ) : null}
            <Button title="Continue" onPress={onSubmit} loading={loading} fullWidth testID="login-submit-button" />
            <TouchableOpacity
              onPress={() => router.push('/(auth)/forgot-password')}
              style={{ marginTop: spacing.md, alignItems: 'center' }}
              testID="login-forgot-password"
            >
              <Txt variant="bodySm" color={colors.primary}>Forgot password?</Txt>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/(auth)/signup')}
              style={{ marginTop: spacing.lg, alignItems: 'center' }}
              testID="login-go-signup"
            >
              <Txt color={colors.textSecondary}>
                New here? <Txt color={colors.primary} style={{ fontWeight: '700' }}>Create an account</Txt>
              </Txt>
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
  logo: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
