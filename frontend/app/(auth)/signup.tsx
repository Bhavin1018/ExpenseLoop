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
import { CurrencyPicker } from '@/src/components/CurrencyPicker';
import { colors, spacing, radii, symbolOf } from '@/src/theme';
import { useAuth } from '@/src/auth';

export default function Signup() {
  const { register } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async () => {
    if (!name.trim() || !email.trim() || password.length < 8) {
      setError('Enter a name, email, and password (8+ characters).');
      return;
    }
    setError('');
    setLoading(true);
    try {
      Keyboard.dismiss();
      await register(email.trim(), password, name.trim(), currency);
      router.replace('/onboarding');
    } catch (e: any) {
      setError(e.message || 'Could not create account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => router.back()} style={styles.back} testID="signup-back">
            <Feather name="arrow-left" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Txt variant="h1">Create account</Txt>
          <Txt variant="bodyLg" color={colors.textSecondary} style={{ marginTop: 6 }}>
            Split smarter with AI on your side.
          </Txt>

          <View style={{ marginTop: spacing.xl }}>
            <Input label="Your name" placeholder="Alex Morgan" value={name} onChangeText={setName} testID="signup-name-input" />
            <Input
              label="Email"
              placeholder="you@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              testID="signup-email-input"
            />
            <Input
              label="Password"
              placeholder="At least 8 characters"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              testID="signup-password-input"
            />

            <Txt variant="bodySm" color={colors.textSecondary} style={{ marginBottom: 6 }}>Default currency</Txt>
            <TouchableOpacity
              onPress={() => setPickerOpen(true)}
              style={styles.currency}
              testID="signup-currency-button"
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Txt variant="h4" style={{ width: 36 }}>{symbolOf(currency)}</Txt>
                <Txt variant="bodyLg">{currency}</Txt>
              </View>
              <Feather name="chevron-down" size={20} color={colors.textSecondary} />
            </TouchableOpacity>

            {error ? (
              <Txt variant="bodySm" color={colors.owe} style={{ marginBottom: spacing.sm }} testID="signup-error">
                {error}
              </Txt>
            ) : null}

            <Button title="Create account" onPress={onSubmit} loading={loading} fullWidth testID="signup-submit-button" />

            <View style={{ marginTop: spacing.md, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 4 }}>
              <Txt variant="bodySm" color={colors.textSecondary}>By signing up you agree to our</Txt>
              <TouchableOpacity onPress={() => router.push('/legal/terms')}>
                <Txt variant="bodySm" color={colors.primary}>Terms</Txt>
              </TouchableOpacity>
              <Txt variant="bodySm" color={colors.textSecondary}>and</Txt>
              <TouchableOpacity onPress={() => router.push('/legal/privacy')}>
                <Txt variant="bodySm" color={colors.primary}>Privacy Policy</Txt>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => router.replace('/(auth)/login')}
              style={{ marginTop: spacing.lg, alignItems: 'center' }}
              testID="signup-go-login"
            >
              <Txt color={colors.textSecondary}>
                Already have an account? <Txt color={colors.primary} style={{ fontWeight: '700' }}>Sign in</Txt>
              </Txt>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <CurrencyPicker value={currency} onChange={setCurrency} open={pickerOpen} onClose={() => setPickerOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, padding: spacing.lg, paddingTop: spacing.md },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md, marginLeft: -8 },
  currency: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.paper,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: spacing.md,
  },
});
