import { useEffect, useState } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Button } from '@/src/components/Button';
import { colors, spacing, radii } from '@/src/theme';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';

/**
 * Deep-link landing for `expenseloop://join?code=XXXX`.
 * If signed in, joins the group and routes to it. If not, sends to login.
 */
export default function JoinByLink() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [status, setStatus] = useState<'joining' | 'error'>('joining');
  const [message, setMessage] = useState('Joining group…');

  useEffect(() => {
    if (authLoading) return;
    if (!code) {
      setStatus('error');
      setMessage('This invite link is missing a code.');
      return;
    }
    if (!user) {
      // Not signed in — go authenticate, keeping the code is out of scope for MVP.
      router.replace('/(auth)/login');
      return;
    }
    (async () => {
      try {
        const g = await api.joinGroup(String(code));
        router.replace({ pathname: '/groups/[id]', params: { id: g.id } });
      } catch (e: any) {
        setStatus('error');
        setMessage(e.message || "We couldn't join that group. The code may be invalid.");
      }
    })();
  }, [authLoading, user, code]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.center}>
        {status === 'joining' ? (
          <>
            <ActivityIndicator color={colors.primary} />
            <Txt variant="bodyLg" color={colors.textSecondary} style={{ marginTop: spacing.md }}>{message}</Txt>
          </>
        ) : (
          <>
            <View style={styles.iconBubble}>
              <Feather name="alert-circle" size={24} color={colors.owe} />
            </View>
            <Txt variant="h4" style={{ marginTop: spacing.md, textAlign: 'center' }}>Couldn't join</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4, textAlign: 'center' }}>
              {message}
            </Txt>
            <Button title="Go home" onPress={() => router.replace('/(tabs)')} style={{ marginTop: spacing.lg }} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  iconBubble: {
    width: 56, height: 56, borderRadius: radii.pill, backgroundColor: colors.owe + '18',
    alignItems: 'center', justifyContent: 'center',
  },
});
