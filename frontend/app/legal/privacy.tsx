// TODO: Replace this placeholder content with reviewed legal copy before App Store submission.
import { StyleSheet, ScrollView, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { colors, spacing } from '@/src/theme';

const LAST_UPDATED = 'January 1, 2025';

export default function PrivacyPolicy() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Go back" accessibilityRole="button">
          <Feather name="arrow-left" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Txt variant="h4" style={{ marginLeft: spacing.md }}>Privacy Policy</Txt>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Txt variant="bodySm" color={colors.textTertiary} style={{ marginBottom: spacing.lg }}>
          Last updated: {LAST_UPDATED}
        </Txt>

        <Section title="1. Data We Collect">
          We collect the following information to provide the ExpenseLoop service:{'\n\n'}
          • Account information: name, email address, and hashed password{'\n'}
          • Expense data: amounts, descriptions, categories, and split details you enter{'\n'}
          • Device tokens for push notifications (optional){'\n'}
          • App usage data for service improvement
        </Section>

        <Section title="2. How We Use Your Data">
          Your data is used exclusively to:{'\n\n'}
          • Provide and maintain the expense splitting service{'\n'}
          • Generate AI-powered spending insights via Anthropic Claude{'\n'}
          • Send push notifications about group activity (when enabled){'\n'}
          • Display accurate exchange rates for multi-currency expenses
        </Section>

        <Section title="3. Third-Party Services">
          ExpenseLoop uses the following third-party services:{'\n\n'}
          • MongoDB Atlas — secure database hosting for your account and expense data{'\n'}
          • Anthropic Claude — AI analysis for expense categorization and insights (expense descriptions and aggregated spending data may be sent){'\n'}
          • Expo Push Notifications — delivery of in-app notifications{'\n'}
          • open.er-api.com — foreign exchange rate data (no personal data sent)
        </Section>

        <Section title="4. Data Sharing">
          We do not sell, trade, or rent your personal information to third parties. Group expense data is
          shared only with other members of the same group, as required to provide the splitting functionality.
        </Section>

        <Section title="5. Data Retention">
          Your data is retained for as long as your account is active. You may delete your account at any
          time from the Profile screen, which will permanently delete all your personal data and remove you
          from all groups.
        </Section>

        <Section title="6. Security">
          We use industry-standard security measures including encrypted data transmission (HTTPS), secure
          token storage on your device (iOS Keychain / Android EncryptedSharedPreferences), and bcrypt
          password hashing. No method of transmission over the internet is 100% secure.
        </Section>

        <Section title="7. Your Rights">
          You have the right to:{'\n\n'}
          • Access your personal data (available in the app){'\n'}
          • Correct inaccurate data (via Profile settings){'\n'}
          • Delete your account and all associated data (via Profile → Delete Account){'\n'}
          • Export your data (contact us at privacy@expenseloop.app)
        </Section>

        <Section title="8. Children's Privacy">
          ExpenseLoop is not directed to children under 13. We do not knowingly collect personal information
          from children under 13. If you believe we have inadvertently collected such information, please
          contact us immediately.
        </Section>

        <Section title="9. Changes to This Policy">
          We may update this Privacy Policy from time to time. We will notify you of significant changes
          within the app. Continued use constitutes acceptance of the updated policy.
        </Section>

        <Section title="10. Contact Us">
          For privacy questions, data requests, or to exercise your rights, contact us at
          privacy@expenseloop.app.
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: string }) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Txt variant="h4" style={{ marginBottom: spacing.xs }}>{title}</Txt>
      <Txt variant="bodyMd" color={colors.textSecondary} style={{ lineHeight: 22 }}>{children}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
});
