import { useCallback, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { Avatar } from '@/src/components/Avatar';
import { SkeletonCard, SkeletonList } from '@/src/components/Skeleton';
import { ErrorState } from '@/src/components/ErrorState';
import { colors, spacing, radii, fmtMoney, CATEGORY_META, symbolOf } from '@/src/theme';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';

export default function Home() {
  const { user } = useAuth();
  const router = useRouter();
  const [dash, setDash] = useState<any | null>(null);
  const [insights, setInsights] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, ins] = await Promise.all([api.dashboard(), api.insights().catch(() => ({ insights: [] }))]);
      setDash(d);
      setInsights(ins.insights || []);
      setError(false);
    } catch (e) {
      if (!dash) setError(true);
    } finally {
      setLoading(false);
    }
  }, [dash]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={{ padding: spacing.lg, gap: spacing.lg }}>
          <SkeletonCard lines={2} />
          <SkeletonList count={4} />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.centered}>
          <ErrorState onRetry={() => { setLoading(true); load(); }} testID="home-error" />
        </View>
      </SafeAreaView>
    );
  }

  const greeting = () => {
    const h = new Date().getHours();
    const period = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const name = user?.name?.split(' ')[0];
    return name ? `${period}, ${name}` : period;
  };

  const cur = dash?.currency || user?.default_currency || 'USD';
  const net = dash?.net ?? 0;
  const youOwe = dash?.you_owe ?? 0;
  const youOwed = dash?.you_are_owed ?? 0;
  const monthSpend = dash?.monthly_spend ?? 0;
  const activity = (dash?.activity ?? []) as any[];
  const hasGroups = (dash?.groups ?? []).length > 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* Top bar — just inbox bell (profile lives in bottom nav) */}
        <View style={styles.topBar}>
          <View>
            <Txt variant="overline" color={colors.textTertiary}>ExpenseLoop</Txt>
            <Txt variant="h2" style={{ marginTop: 2 }} testID="home-greeting">
              {greeting()}
            </Txt>
          </View>
          <TouchableOpacity onPress={() => router.push('/inbox')} style={styles.bellBtn} testID="home-inbox-btn" accessibilityLabel="Open notifications" accessibilityRole="button">
            <Feather name="bell" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* Balance hero */}
        <Card variant="elevated" style={{ marginTop: spacing.md }}>
          <Txt variant="overline" color={colors.textSecondary}>Your net balance</Txt>
          <Txt variant="h1" color={net >= 0 ? colors.owed : colors.owe} style={{ marginTop: 4 }} testID="home-net-balance">
            {fmtMoney(net, cur)}
          </Txt>
          <View style={styles.balRow}>
            <View style={styles.balCol}>
              <Txt variant="bodySm" color={colors.textSecondary}>You owe</Txt>
              <Txt variant="h4" color={colors.owe} testID="home-you-owe">{fmtMoney(youOwe, cur)}</Txt>
            </View>
            <View style={[styles.balCol, { borderLeftWidth: 1, borderLeftColor: colors.border, paddingLeft: spacing.md }]}>
              <Txt variant="bodySm" color={colors.textSecondary}>You are owed</Txt>
              <Txt variant="h4" color={colors.owed} testID="home-you-owed">{fmtMoney(youOwed, cur)}</Txt>
            </View>
          </View>
        </Card>

        {/* Quick actions */}
        <View style={styles.quickRow}>
          <QuickAction icon="plus" label="Add expense" onPress={() => router.push('/expense/new')} testID="home-add-expense" />
          <QuickAction icon="users" label="New group" onPress={() => router.push('/groups/new')} testID="home-new-group" />
          <QuickAction icon="trending-up" label="Insights" onPress={() => router.push('/(tabs)/insights')} testID="home-insights" />
        </View>

        {/* Monthly spend */}
        <Card style={{ marginTop: spacing.lg, flexDirection: 'row', alignItems: 'center' }}>
          <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
            <Feather name="calendar" size={20} color={colors.primary} />
          </View>
          <View style={{ marginLeft: spacing.md, flex: 1 }}>
            <Txt variant="bodySm" color={colors.textSecondary}>This month, your share</Txt>
            <Txt variant="h3" testID="home-month-spend">{fmtMoney(monthSpend, cur)}</Txt>
          </View>
        </Card>

        {/* AI insights */}
        {insights.length > 0 ? (
          <View style={{ marginTop: spacing.lg }}>
            <View style={styles.sectionHeader}>
              <Txt variant="h4">AI Insights</Txt>
              <TouchableOpacity onPress={() => router.push('/(tabs)/insights')} testID="home-see-insights">
                <Txt variant="bodySm" color={colors.primary}>See all</Txt>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: spacing.md }}>
              {insights.slice(0, 3).map((it, i) => (
                <Card key={i} variant="ai" style={styles.insightCard}>
                  <View style={[styles.iconBubble, { backgroundColor: 'rgba(212,163,115,0.2)' }]}>
                    <Feather name="zap" size={16} color={colors.aiAccent} />
                  </View>
                  <Txt variant="h4" style={{ marginTop: spacing.sm }}>{it.title}</Txt>
                  <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>{it.body}</Txt>
                </Card>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Empty state CTA */}
        {!hasGroups && (
          <Card variant="elevated" style={{ marginTop: spacing.lg, alignItems: 'center', padding: spacing.xl }}>
            <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft, width: 56, height: 56, borderRadius: 28 }]}>
              <Feather name="users" size={28} color={colors.primary} />
            </View>
            <Txt variant="h4" style={{ marginTop: spacing.md, textAlign: 'center' }}>Create your first group</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ textAlign: 'center', marginTop: 4 }}>
              Invite friends, split expenses, and track who owes what.
            </Txt>
            <TouchableOpacity
              onPress={() => router.push('/groups/new')}
              style={[styles.qa, { marginTop: spacing.md, paddingHorizontal: spacing.xl }]}
              testID="home-empty-new-group"
            >
              <Txt variant="bodyMd" color={colors.primary}>New Group</Txt>
            </TouchableOpacity>
          </Card>
        )}

        {/* Activity */}
        <View style={{ marginTop: spacing.lg }}>
          <Txt variant="h4">Recent activity</Txt>
          <View style={{ marginTop: spacing.sm }}>
            {activity.length === 0 ? (
              <Card>
                <Txt variant="bodyMd" color={colors.textSecondary}>
                  No activity yet. Create a group and add your first expense to get started.
                </Txt>
              </Card>
            ) : (
              activity.slice(0, 8).map((a) => <ActivityRow key={a.id} a={a} currencySymbol={symbolOf(cur)} />)
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function QuickAction({ icon, label, onPress, testID }: any) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.qa} testID={testID}>
      <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
        <Feather name={icon} size={20} color={colors.primary} />
      </View>
      <Txt variant="bodySm" style={{ marginTop: 6, textAlign: 'center' }} color={colors.textPrimary}>
        {label}
      </Txt>
    </TouchableOpacity>
  );
}

function ActivityRow({ a, currencySymbol }: { a: any; currencySymbol: string }) {
  const label = (() => {
    if (a.action === 'expense_created') return `Expense: ${a.meta?.description || ''}`;
    if (a.action === 'expense_deleted') return `Removed: ${a.meta?.description || ''}`;
    if (a.action === 'group_created') return `Group "${a.meta?.name}" created`;
    if (a.action === 'member_added') return `${a.meta?.member_name} joined`;
    if (a.action === 'settlement') return `Settle up ${currencySymbol}${a.meta?.amount}`;
    return a.action;
  })();
  return (
    <View style={styles.activityRow}>
      <View style={[styles.iconBubble, { backgroundColor: colors.bg, width: 36, height: 36, borderRadius: 18 }]}>
        <Feather name="activity" size={16} color={colors.textSecondary} />
      </View>
      <View style={{ flex: 1, marginLeft: spacing.sm }}>
        <Txt variant="bodyMd">{label}</Txt>
        <Txt variant="bodySm" color={colors.textTertiary}>
          {new Date(a.created_at).toLocaleString()}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balRow: { flexDirection: 'row', marginTop: spacing.md, gap: spacing.md },
  balCol: { flex: 1 },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md, gap: spacing.sm },
  qa: { flex: 1, backgroundColor: colors.paper, borderRadius: radii.xl, paddingVertical: spacing.md, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  bellBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.border },
  iconBubble: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  insightCard: { width: 260, marginRight: spacing.sm },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
