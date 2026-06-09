import { useCallback, useEffect, useState } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Alert, RefreshControl, Modal, KeyboardAvoidingView, Platform, FlatList,
  Share, Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { Avatar } from '@/src/components/Avatar';
import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { colors, spacing, radii, fmtMoney, CATEGORY_META, coverById } from '@/src/theme';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';

type Tab = 'expenses' | 'balances';

export default function GroupDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [group, setGroup] = useState<any | null>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [balances, setBalances] = useState<any | null>(null);
  const [tab, setTab] = useState<Tab>('expenses');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [settle, setSettle] = useState<any | null>(null);
  const [pendingInvites, setPendingInvites] = useState<any[]>([]);
  const [inviteLink, setInviteLink] = useState<{ code: string; deep_link: string } | null>(null);
  const [linkLoading, setLinkLoading] = useState(false);
  const [settlingAll, setSettlingAll] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [g, ex, bal, inv] = await Promise.all([
        api.group(id), api.expenses(id), api.balances(id),
        api.pendingInvites(id).catch(() => []),
      ]);
      setGroup(g);
      setExpenses(ex || []);
      setBalances(bal);
      setPendingInvites(inv || []);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load group');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const memberById = (uid: string) =>
    (group?.member_profiles || []).find((m: any) => m.id === uid);

  const submitMember = async () => {
    if (!memberEmail.trim()) return;
    setAdding(true);
    try {
      const g = await api.addMember(id!, memberEmail.trim());
      setGroup(g);
      setMemberEmail('');
      setAddOpen(false);
      await load();
    } catch (e: any) {
      Alert.alert('Could not add', e.message || 'Failed');
    } finally {
      setAdding(false);
    }
  };

  const generateLink = async () => {
    setLinkLoading(true);
    try {
      const res = await api.inviteLink(id!);
      setInviteLink(res);
      return res;
    } catch (e: any) {
      Alert.alert('Could not create link', e.message || 'Failed');
      return null;
    } finally {
      setLinkLoading(false);
    }
  };

  const shareInviteLink = async () => {
    const link = inviteLink || (await generateLink());
    if (!link) return;
    try {
      await Share.share({
        message: 'Join my group on ExpenseLoop: ' + link.deep_link + '  (code: ' + link.code + ')',
      });
    } catch (e: any) {
      Alert.alert('Could not share', e.message || 'Failed');
    }
  };

  const copyCode = () => {
    if (!inviteLink) return;
    Clipboard.setString(inviteLink.code);
    Alert.alert('Copied', 'Invite code copied to clipboard.');
  };

  const settleAll = () =>
    Alert.alert('Settle all balances?', 'This records settlements for every simplified debt in this group.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Settle all', onPress: async () => {
          setSettlingAll(true);
          try {
            await api.settleAll(id!);
            setBalances((b: any) => (b ? { ...b, simplified: [] } : b));
            await load();
          } catch (e: any) {
            Alert.alert('Failed', e.message || '');
          } finally {
            setSettlingAll(false);
          }
        },
      },
    ]);

  const deleteExpense = (eid: string) =>
    Alert.alert('Delete expense?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            await api.deleteExpense(eid);
            await load();
          } catch (e: any) {
            Alert.alert('Failed', e.message || '');
          }
        },
      },
    ]);

  const recordSettlement = async () => {
    if (!settle) return;
    try {
      await api.createSettlement({
        group_id: id,
        from_user: settle.from_user,
        to_user: settle.to_user,
        amount: settle.amount,
        currency: balances?.currency || 'USD',
      });
      setSettle(null);
      await load();
    } catch (e: any) {
      Alert.alert('Failed', e.message || '');
    }
  };

  if (loading || !group) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.centered}><ActivityIndicator color={colors.primary} /></View>
      </SafeAreaView>
    );
  }

  const cur = group.currency;
  const isOwner = group.created_by === user?.id;

  const handleGroupMenu = () => {
    if (isOwner) {
      Alert.alert(group.name, 'Group options', [
        {
          text: 'Delete Group',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Delete Group?', 'This will delete all expenses and settlements. This cannot be undone.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await api.deleteGroup(id!);
                    router.back();
                  } catch (e: any) {
                    Alert.alert('Failed', e.message || '');
                  }
                },
              },
            ]),
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } else {
      Alert.alert(group.name, 'Group options', [
        {
          text: 'Leave Group',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Leave Group?', `You will be removed from "${group.name}" and lose access to its expenses.`, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Leave',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await api.leaveGroup(id!);
                    router.back();
                  } catch (e: any) {
                    Alert.alert('Failed', e.message || '');
                  }
                },
              },
            ]),
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} testID="group-back" accessibilityLabel="Go back" accessibilityRole="button">
          <Feather name="arrow-left" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Txt variant="h4" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>{group.name}</Txt>
        <View style={{ flexDirection: 'row' }}>
          <TouchableOpacity onPress={() => setAddOpen(true)} style={styles.iconBtn} testID="group-add-member" accessibilityLabel="Invite member" accessibilityRole="button">
            <Feather name="user-plus" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleGroupMenu} style={styles.iconBtn} testID="group-overflow-menu" accessibilityLabel="Group options" accessibilityRole="button">
            <Feather name="more-vertical" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }
      >
        <LinearGradient
          colors={coverById(group.cover_url).colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.coverBanner}
          testID="group-cover-banner"
        >
          <Txt variant="h3" color={colors.textInverse} numberOfLines={1} style={{ fontWeight: '700' }}>
            {group.name}
          </Txt>
        </LinearGradient>

        <Card variant="elevated">
          <Txt variant="overline" color={colors.textSecondary}>Your balance here</Txt>
          <Txt
            variant="h1"
            color={(group.your_balance ?? 0) >= 0 ? colors.owed : colors.owe}
            testID="group-your-balance"
          >
            {fmtMoney(group.your_balance || 0, cur)}
          </Txt>
          <View style={{ flexDirection: 'row', marginTop: spacing.sm, gap: spacing.lg }}>
            <View>
              <Txt variant="bodySm" color={colors.textSecondary}>Total spend</Txt>
              <Txt variant="h4">{fmtMoney(group.total_spend || 0, cur)}</Txt>
            </View>
            <View>
              <Txt variant="bodySm" color={colors.textSecondary}>Members</Txt>
              <Txt variant="h4">{group.member_profiles?.length || 0}</Txt>
            </View>
          </View>
        </Card>

        {/* members */}
        <View style={{ marginTop: spacing.lg }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {(group.member_profiles || []).map((m: any) => (
              <View key={m.id} style={{ alignItems: 'center', marginRight: spacing.md }}>
                <Avatar name={m.name} color={m.avatar_color} size={44} />
                <Txt variant="bodySm" style={{ marginTop: 4 }} numberOfLines={1}>
                  {m.id === user?.id ? 'You' : m.name.split(' ')[0]}
                </Txt>
              </View>
            ))}
            <TouchableOpacity
              onPress={() => setAddOpen(true)}
              style={[styles.addMemberPill]}
              testID="group-invite-quick"
            >
              <Feather name="user-plus" size={18} color={colors.primary} />
              <Txt variant="bodySm" color={colors.primary} style={{ marginTop: 4 }}>Invite</Txt>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {pendingInvites.length > 0 ? (
          <Card style={{ marginTop: spacing.md, flexDirection: 'row', alignItems: 'center' }}>
            <View style={[styles.catIcon, { backgroundColor: colors.aiAccentSoft }]}>
              <Feather name="clock" size={16} color={colors.aiAccent} />
            </View>
            <View style={{ flex: 1, marginLeft: spacing.sm }}>
              <Txt variant="bodyMd" style={{ fontWeight: '600' }}>
                {pendingInvites.length} pending invite{pendingInvites.length === 1 ? '' : 's'}
              </Txt>
              <Txt variant="bodySm" color={colors.textSecondary} numberOfLines={1}>
                {pendingInvites.map((i) => i.email).join(', ')}
              </Txt>
            </View>
            <TouchableOpacity
              onPress={async () => {
                for (const inv of pendingInvites) {
                  await api.cancelInvite(id!, inv.id).catch(() => {});
                }
                await load();
              }}
              testID="group-clear-invites"
            >
              <Txt variant="bodySm" color={colors.owe} style={{ fontWeight: '600' }}>Clear</Txt>
            </TouchableOpacity>
          </Card>
        ) : null}

        {/* tabs */}
        <View style={styles.tabs}>
          <TouchableOpacity
            onPress={() => setTab('expenses')}
            style={[styles.tabBtn, tab === 'expenses' && styles.tabBtnActive]}
            testID="group-tab-expenses"
          >
            <Txt variant="bodyMd" color={tab === 'expenses' ? colors.textInverse : colors.textPrimary} style={{ fontWeight: '600' }}>
              Expenses
            </Txt>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTab('balances')}
            style={[styles.tabBtn, tab === 'balances' && styles.tabBtnActive]}
            testID="group-tab-balances"
          >
            <Txt variant="bodyMd" color={tab === 'balances' ? colors.textInverse : colors.textPrimary} style={{ fontWeight: '600' }}>
              Balances
            </Txt>
          </TouchableOpacity>
        </View>

        {tab === 'expenses' ? (
          expenses.length === 0 ? (
            <Card style={{ marginTop: spacing.md }}>
              <Txt variant="h4">No expenses yet</Txt>
              <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>
                Tap the button below to add your first expense.
              </Txt>
            </Card>
          ) : (
            expenses.map((e) => {
              const meta = CATEGORY_META[e.category] || CATEGORY_META.general;
              const payer = memberById(e.paid_by);
              const yourShare = (e.splits || []).find((s: any) => s.user_id === user?.id)?.amount ?? 0;
              return (
                <TouchableOpacity
                  key={e.id}
                  onPress={() => router.push({ pathname: '/expense/new', params: { group_id: id, expense_id: e.id } })}
                  onLongPress={() => deleteExpense(e.id)}
                  activeOpacity={0.85}
                  style={styles.expenseRow}
                  testID={`expense-row-${e.id}`}
                >
                  <View style={[styles.catIcon, { backgroundColor: meta.color + '22' }]}>
                    <Feather name={meta.icon as any} size={18} color={meta.color} />
                  </View>
                  <View style={{ flex: 1, marginLeft: spacing.md }}>
                    <Txt variant="bodyLg" style={{ fontWeight: '600' }}>{e.description}</Txt>
                    <Txt variant="bodySm" color={colors.textSecondary}>
                      {payer?.id === user?.id ? 'You paid' : `${payer?.name || 'Member'} paid`} · {new Date(e.date).toLocaleDateString()}
                    </Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt variant="h4">{fmtMoney(e.amount, e.currency)}</Txt>
                    <Txt variant="bodySm" color={colors.textSecondary}>your {fmtMoney(yourShare, e.currency)}</Txt>
                  </View>
                </TouchableOpacity>
              );
            })
          )
        ) : (
          <View style={{ marginTop: spacing.md }}>
            <Txt variant="h4">Simplified debts</Txt>
            {balances?.simplified?.length ? (
              <>
              {balances.simplified.map((d: any, i: number) => {
                const from = memberById(d.from_user);
                const to = memberById(d.to_user);
                const youArePayer = d.from_user === user?.id;
                return (
                  <Card key={i} style={{ marginTop: spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Avatar name={from?.name || '?'} color={from?.avatar_color} size={36} />
                      <Feather name="arrow-right" size={18} color={colors.textTertiary} style={{ marginHorizontal: 8 }} />
                      <Avatar name={to?.name || '?'} color={to?.avatar_color} size={36} />
                      <View style={{ flex: 1, marginLeft: spacing.sm }}>
                        <Txt variant="bodyMd">
                          {youArePayer ? 'You' : from?.name} → {d.to_user === user?.id ? 'You' : to?.name}
                        </Txt>
                        <Txt variant="h4" color={colors.owe}>{fmtMoney(d.amount, balances.currency)}</Txt>
                      </View>
                      <TouchableOpacity
                        onPress={() => setSettle(d)}
                        style={styles.settleBtn}
                        testID={`group-settle-${i}`}
                      >
                        <Txt color={colors.textInverse} style={{ fontWeight: '700' }}>Settle</Txt>
                      </TouchableOpacity>
                    </View>
                  </Card>
                );
              })}
              <Button
                title="Settle all"
                variant="secondary"
                onPress={settleAll}
                loading={settlingAll}
                fullWidth
                style={{ marginTop: spacing.md }}
                testID="group-settle-all"
              />
              </>
            ) : (
              <Card style={{ marginTop: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Feather name="check-circle" size={18} color={colors.owed} />
                  <Txt variant="bodyLg" style={{ marginLeft: 8 }}>All settled up!</Txt>
                </View>
              </Card>
            )}
          </View>
        )}
      </ScrollView>

      <TouchableOpacity
        onPress={() => router.push({ pathname: '/expense/new', params: { group_id: id } })}
        style={styles.fab}
        testID="group-add-expense-fab"
        accessibilityLabel="Add expense"
        accessibilityRole="button"
      >
        <Feather name="plus" size={20} color={colors.textInverse} />
        <Txt color={colors.textInverse} style={{ fontWeight: '700', marginLeft: 6 }}>Add expense</Txt>
      </TouchableOpacity>

      {/* Invite member modal */}
      <Modal visible={addOpen} animationType="slide" transparent onRequestClose={() => setAddOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={styles.backdrop}>
            <View style={styles.sheet}>
              <View style={styles.handle} />
              <Txt variant="h3">Invite member</Txt>
              <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>
                Enter the email address of someone who already has an ExpenseLoop account.
              </Txt>
              <View style={{ marginTop: spacing.md }}>
                <Input
                  placeholder="friend@example.com"
                  value={memberEmail}
                  onChangeText={setMemberEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  testID="invite-email-input"
                />
                <Button title="Add to group" onPress={submitMember} loading={adding} fullWidth testID="invite-submit" />
              </View>

              <View style={styles.inviteDivider} />

              <Txt variant="bodyMd" style={{ fontWeight: '600' }}>Or share an invite link</Txt>
              <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: 2 }}>
                Anyone with the link or code can join this group.
              </Txt>

              {inviteLink ? (
                <View style={{ alignItems: 'center', marginTop: spacing.md }}>
                  <Image
                    source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(inviteLink.deep_link)}` }}
                    style={styles.qr}
                    contentFit="contain"
                    testID="invite-qr"
                  />
                  <Txt variant="bodyMd" selectable style={{ marginTop: spacing.sm, fontWeight: '700', letterSpacing: 1 }} testID="invite-code">
                    {inviteLink.code}
                  </Txt>
                  <Button title="Copy code" variant="secondary" onPress={copyCode} fullWidth style={{ marginTop: spacing.sm }} testID="invite-copy-code" />
                </View>
              ) : (
                <Button
                  title="Generate link"
                  variant="secondary"
                  onPress={generateLink}
                  loading={linkLoading}
                  fullWidth
                  style={{ marginTop: spacing.md }}
                  testID="invite-generate-link"
                />
              )}

              <Button
                title="Share invite link"
                onPress={shareInviteLink}
                loading={linkLoading && !inviteLink}
                fullWidth
                style={{ marginTop: spacing.sm }}
                testID="invite-share-link"
              />

              <Button title="Cancel" variant="ghost" onPress={() => setAddOpen(false)} fullWidth style={{ marginTop: 6 }} testID="invite-cancel" />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Settle confirm modal */}
      <Modal visible={!!settle} animationType="fade" transparent onRequestClose={() => setSettle(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: spacing.xl }]}>
            <Txt variant="h3">Record settlement</Txt>
            {settle ? (
              <>
                <Txt variant="bodyLg" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
                  {settle.from_user === user?.id ? 'You' : memberById(settle.from_user)?.name} pays{' '}
                  {settle.to_user === user?.id ? 'you' : memberById(settle.to_user)?.name}
                </Txt>
                <Txt variant="h1" style={{ marginTop: spacing.sm }}>{fmtMoney(settle.amount, balances?.currency || 'USD')}</Txt>
                <Button title="Confirm settlement" onPress={recordSettlement} fullWidth style={{ marginTop: spacing.md }} testID="settle-confirm" />
                <Button title="Cancel" variant="ghost" onPress={() => setSettle(null)} fullWidth testID="settle-cancel" />
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  addMemberPill: {
    width: 64, height: 64, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row', backgroundColor: colors.primarySoft, borderRadius: radii.pill,
    padding: 4, marginTop: spacing.lg,
  },
  tabBtn: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: radii.pill },
  tabBtnActive: { backgroundColor: colors.primary },
  expenseRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  catIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  settleBtn: {
    backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: radii.pill,
  },
  fab: {
    position: 'absolute', bottom: spacing.lg, right: spacing.lg, flexDirection: 'row',
    alignItems: 'center', backgroundColor: colors.primary, paddingHorizontal: 18, paddingVertical: 14,
    borderRadius: radii.pill, shadowColor: '#111812', shadowOpacity: 0.2, shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(17,24,18,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.paper, borderTopLeftRadius: radii.xl2, borderTopRightRadius: radii.xl2,
    padding: spacing.lg,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.md },
  coverBanner: {
    height: 80, borderRadius: radii.xl2, paddingHorizontal: spacing.md,
    justifyContent: 'flex-end', paddingBottom: spacing.sm, marginBottom: spacing.md,
    overflow: 'hidden',
  },
  inviteDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.lg },
  qr: { width: 180, height: 180, borderRadius: radii.md, backgroundColor: colors.paper },
});
