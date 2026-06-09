import { useCallback, useState } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Modal, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { colors, spacing, radii, fmtMoney, coverById } from '@/src/theme';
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
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);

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

  const submitJoin = async () => {
    if (!joinCode.trim()) return;
    setJoining(true);
    try {
      const g = await api.joinGroup(joinCode.trim());
      setJoinOpen(false);
      setJoinCode('');
      await load();
      router.push({ pathname: '/groups/[id]', params: { id: g.id } });
    } catch (e: any) {
      Alert.alert('Could not join', e.message || 'Check the code and try again.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Txt variant="h2">Groups</Txt>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <TouchableOpacity
            onPress={() => setJoinOpen(true)}
            style={styles.joinBtn}
            testID="groups-join-btn"
            accessibilityLabel="Join a group with a code"
            accessibilityRole="button"
          >
            <Feather name="log-in" size={18} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/groups/new')}
            style={styles.addBtn}
            testID="groups-create-btn"
          >
            <Feather name="plus" size={20} color={colors.textInverse} />
          </TouchableOpacity>
        </View>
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
            <LinearGradient
              colors={coverById(item.cover_url).colors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.icon}
            >
              <Feather name={TYPE_ICON[item.type] || 'users'} size={22} color={colors.textInverse} />
            </LinearGradient>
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

      <Modal visible={joinOpen} transparent animationType="slide" onRequestClose={() => setJoinOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={styles.backdrop}>
            <View style={styles.sheet}>
              <View style={styles.handle} />
              <Txt variant="h3">Join a group</Txt>
              <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>
                Paste an invite code a friend shared with you.
              </Txt>
              <View style={{ marginTop: spacing.md }}>
                <Input
                  placeholder="Invite code"
                  value={joinCode}
                  onChangeText={setJoinCode}
                  autoCapitalize="none"
                  autoCorrect={false}
                  testID="groups-join-code-input"
                />
                <Button title="Join group" onPress={submitJoin} loading={joining} fullWidth testID="groups-join-submit" />
                <Button title="Cancel" variant="ghost" onPress={() => setJoinOpen(false)} fullWidth style={{ marginTop: 6 }} />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  joinBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.paper, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: spacing.lg, paddingBottom: spacing.xxxl },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.md },
  cta: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
});
