import { useCallback, useState } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { colors, spacing, radii, fmtMoney } from '@/src/theme';
import { api } from '@/src/api';

const TYPE_ICON: Record<string, any> = {
  trip: 'map',
  home: 'home',
  couple: 'heart',
  office: 'briefcase',
  friends: 'users',
  other: 'circle',
};

export default function GroupsScreen() {
  const router = useRouter();
  const [groups, setGroups] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const g = await api.groups();
      setGroups(g || []);
    } catch {
      setGroups([]);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Txt variant="h2">Groups</Txt>
        <TouchableOpacity
          onPress={() => router.push('/groups/new')}
          style={styles.addBtn}
          testID="groups-create-btn"
        >
          <Feather name="plus" size={20} color={colors.textInverse} />
        </TouchableOpacity>
      </View>

      <FlatList
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl }}
        data={groups}
        keyExtractor={(g) => g.id}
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
        ListEmptyComponent={() => (
          <Card>
            <Txt variant="h4">No groups yet</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 6 }}>
              Create your first group to start splitting expenses with friends, roommates, or coworkers.
            </Txt>
            <TouchableOpacity
              onPress={() => router.push('/groups/new')}
              style={styles.cta}
              testID="groups-empty-cta"
            >
              <Txt color={colors.textInverse} style={{ fontWeight: '700' }}>Create a group</Txt>
            </TouchableOpacity>
          </Card>
        )}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/groups/[id]', params: { id: item.id } })}
            activeOpacity={0.85}
            style={styles.groupCard}
            testID={`group-row-${item.id}`}
          >
            <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
              <Feather name={TYPE_ICON[item.type] || 'users'} size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <Txt variant="h4">{item.name}</Txt>
              <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: 2 }}>
                {item.member_profiles?.length || 0} members · {item.currency}
              </Txt>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Txt variant="bodySm" color={colors.textSecondary}>
                {item.your_balance > 0 ? 'You get' : item.your_balance < 0 ? 'You owe' : 'Settled'}
              </Txt>
              <Txt
                variant="h4"
                color={item.your_balance > 0 ? colors.owed : item.your_balance < 0 ? colors.owe : colors.textPrimary}
              >
                {item.your_balance === 0 ? '—' : fmtMoney(Math.abs(item.your_balance), item.currency)}
              </Txt>
            </View>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.paper,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.xl,
    marginBottom: spacing.sm + 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  cta: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
});
