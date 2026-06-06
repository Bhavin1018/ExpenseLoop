// TODO: Replace this placeholder content with reviewed legal copy before App Store submission.
import { StyleSheet, ScrollView, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { colors, spacing } from '@/src/theme';

const LAST_UPDATED = 'January 1, 2025';

export default function TermsOfService() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Go back" accessibilityRole="button">
          <Feather name="arrow-left" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Txt variant="h4" style={{ marginLeft: spacing.md }}>Terms of Service</Txt>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Txt variant="bodySm" color={colors.textTertiary} style={{ marginBottom: spacing.lg }}>
          Last updated: {LAST_UPDATED}
        </Txt>

        <Section title="1. Acceptance of Terms">
          By downloading, installing, or using ExpenseLoop, you agree to be bound by these Terms of Service.
          If you do not agree, please do not use the app.
        </Section>

        <Section title="2. Description of Service">
          ExpenseLoop is a mobile application that helps groups of people track shared expenses, split costs,
          and settle debts. Features include group expense management, AI-powered categorization and insights,
          and multi-currency support.
        </Section>

        <Section title="3. User Accounts">
          You are responsible for maintaining the confidentiality of your account credentials. You agree to
          notify us immediately of any unauthorized use of your account. We reserve the right to terminate
          accounts that violate these terms.
        </Section>

        <Section title="4. User Content">
          You retain ownership of expense data you create. By using ExpenseLoop, you grant us a limited
          license to store and process your data solely to provide the service. You are responsible for the
          accuracy of expense information you enter.
        </Section>

        <Section title="5. Prohibited Uses">
          You agree not to use ExpenseLoop to: (a) violate any applicable laws or regulations; (b) upload
          malicious content; (c) attempt to gain unauthorized access to the service or its infrastructure;
          (d) use automated means to access the service without our permission.
        </Section>

        <Section title="6. Disclaimers">
          ExpenseLoop provides tools to record and split expenses. We do not provide financial, legal, or
          accounting advice. Expense calculations are provided for convenience; you are responsible for
          verifying accuracy. The service is provided "as is" without warranties of any kind.
        </Section>

        <Section title="7. Limitation of Liability">
          To the maximum extent permitted by law, ExpenseLoop and its operators shall not be liable for any
          indirect, incidental, special, or consequential damages arising from your use of the service,
          including any financial discrepancies in expense calculations.
        </Section>

        <Section title="8. Governing Law">
          These terms are governed by the laws of the State of Delaware, United States, without regard to
          its conflict of law provisions.
        </Section>

        <Section title="9. Changes to Terms">
          We may update these terms from time to time. Continued use of the app after changes constitutes
          acceptance of the new terms. We will notify you of material changes within the app.
        </Section>

        <Section title="10. Contact">
          For questions about these terms, please contact us at legal@expenseloop.app.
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
