import { useCallback, useState } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { Button } from '@/src/components/Button';
import { colors, spacing, radii } from '@/src/theme';
import { api } from '@/src/api';

const TYPE_META: Record<string, { icon: string; color: string }> = {
  group_invite: { icon: 'user-plus', color: '#457B9D' },
  group_joined: { icon: 'check-circle', color: '#287554' },
  expense_added: { icon: 'plus-circle', color: '#1E3A2B' },
  settled_up: { icon: 'check-square', color: '#287554' },
  settle_reminder: { icon: 'clock', color: '#C84C31' },
};

function timeAgo(iso: string): string {
  try {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  } catch {
    return '';
  }
}

export default function Inbox() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const [pending, setPending] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, inv] = await Promise.all([
        api.notifications(),
        api.myPendingInvites().catch(() => []),
      ]);
      setItems(d.items || []);
      setUnread(d.unread || 0);
      setPending(inv || []);
    } catch {
      setItems([]);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const accept = async (inv: any) => {
    try {
      const r = await api.acceptInvite(inv.id);
      setPending((p) => p.filter((x) => x.id !== inv.id));
      await load();
      if (r.group_id) router.push({ pathname: '/groups/[id]', params: { id: r.group_id } });
    } catch (e: any) {
      Alert.alert('Could not accept', e.message || 'Try again.');
    }
  };

  const decline = async (inv: any) => {
    setPending((p) => p.filter((x) => x.id !== inv.id));
    try { await api.declineInvite(inv.id); } catch {}
  };

  const onTap = async (n: any) => {
    try { await api.markRead(n.id); } catch {}
    if (n.data?.group_id) {
      router.push({ pathname: '/groups/[id]', params: { id: n.data.group_id } });
    }
    await load();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} testID="inbox-back">
          <Feather name="arrow-left" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Txt variant="h3">Inbox</Txt>
        <TouchableOpacity
          onPress={async () => { await api.markAllRead(); await load(); }}
          style={styles.iconBtn}
          testID="inbox-mark-all"
        >
          <Feather name="check-circle" size={20} color={unread > 0 ? colors.primary : colors.textTertiary} />
        </TouchableOpacity>
      </View>
      <FlatList
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        data={items}
        keyExtractor={(it) => it.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          pending.length > 0 ? (
            <View style={{ marginBottom: spacing.md }}>
              <Txt variant="overline" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>
                Group invites
              </Txt>
              {pending.map((inv) => (
                <Card key={inv.id} style={{ marginBottom: spacing.sm }} testID={`inbox-invite-${inv.id}`}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={[styles.iconBubble, { backgroundColor: '#457B9D22' }]}>
                      <Feather name="user-plus" size={18} color="#457B9D" />
                    </View>
                    <View style={{ flex: 1, marginLeft: spacing.sm }}>
                      <Txt variant="bodyLg" style={{ fontWeight: '700' }}>{inv.group_name}</Txt>
                      <Txt variant="bodySm" color={colors.textSecondary}>
                        Invited by {inv.invited_by_name}
                      </Txt>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                    <Button title="Accept" onPress={() => accept(inv)} style={{ flex: 1 }} testID={`inbox-invite-accept-${inv.id}`} />
                    <Button title="Decline" variant="ghost" onPress={() => decline(inv)} style={{ flex: 1 }} testID={`inbox-invite-decline-${inv.id}`} />
                  </View>
                </Card>
              ))}
            </View>
          ) : null
        }
        ListEmptyComponent={
          <Card testID="inbox-empty">
            <View style={{ alignItems: 'center', paddingVertical: spacing.lg }}>
              <View style={[styles.emptyIcon]}>
                <Feather name="bell" size={28} color={colors.textTertiary} />
              </View>
              <Txt variant="h4" style={{ marginTop: spacing.md }}>You're all caught up</Txt>
              <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4, textAlign: 'center' }}>
                Invites, new expenses, and settlements will land here.
              </Txt>
            </View>
          </Card>
        }
        renderItem={({ item }) => {
          const meta = TYPE_META[item.type] || { icon: 'bell', color: colors.primary };
          const isUnread = !item.read_at;
          return (
            <TouchableOpacity
              onPress={() => onTap(item)}
              activeOpacity={0.85}
              style={[styles.row, isUnread && styles.rowUnread]}
              testID={`inbox-item-${item.id}`}
            >
              <View style={[styles.iconBubble, { backgroundColor: meta.color + '22' }]}>
                <Feather name={meta.icon as any} size={18} color={meta.color} />
              </View>
              <View style={{ flex: 1, marginLeft: spacing.sm }}>
                <Txt variant="bodyLg" style={{ fontWeight: isUnread ? '700' : '500' }}>{item.title}</Txt>
                <Txt variant="bodyMd" color={colors.textSecondary} numberOfLines={2}>{item.body}</Txt>
                <Txt variant="bodySm" color={colors.textTertiary} style={{ marginTop: 2 }}>{timeAgo(item.created_at)}</Txt>
              </View>
              {isUnread ? <View style={styles.dot} /> : null}
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg, paddingBottom: spacing.sm },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, backgroundColor: colors.paper, borderRadius: radii.xl, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border },
  rowUnread: { borderColor: colors.primary + '55', backgroundColor: '#FBFDFC' },
  iconBubble: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginLeft: spacing.sm },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
