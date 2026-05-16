import { useCallback, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { colors, spacing, fmtMoney, CATEGORY_META } from '@/src/theme';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';

export default function InsightsScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const d = await api.insights();
      setData(d);
    } catch {
      setData({ insights: [], summary: null });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const cur = user?.default_currency || 'USD';
  const byCat = data?.summary?.by_category || {};
  const byGroup = data?.summary?.by_group || {};
  const total = data?.summary?.your_total_60d || 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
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
        <Txt variant="h2">AI Insights</Txt>
        <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>
          Personalized for the last 60 days.
        </Txt>

        {loading ? (
          <View style={{ marginTop: spacing.xl, alignItems: 'center' }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <>
            <Card variant="ai" style={{ marginTop: spacing.lg }}>
              <Txt variant="overline" color={colors.aiAccent}>Your spend</Txt>
              <Txt variant="h1" style={{ marginTop: 4 }} testID="insights-total">{fmtMoney(total, cur)}</Txt>
              <Txt variant="bodySm" color={colors.textSecondary}>Across all your groups, last 60 days</Txt>
            </Card>

            <View style={{ marginTop: spacing.lg }}>
              <Txt variant="h4">Smart takeaways</Txt>
              {(data?.insights || []).map((it: any, i: number) => (
                <Card key={i} variant="ai" style={{ marginTop: spacing.sm }} testID={`insight-card-${i}`}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Feather name="zap" size={16} color={colors.aiAccent} />
                    <Txt variant="h4" style={{ marginLeft: 6 }}>{it.title}</Txt>
                  </View>
                  <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>{it.body}</Txt>
                </Card>
              ))}
            </View>

            {Object.keys(byCat).length > 0 ? (
              <View style={{ marginTop: spacing.lg }}>
                <Txt variant="h4">By category</Txt>
                <Card style={{ marginTop: spacing.sm }}>
                  {Object.entries(byCat)
                    .sort((a: any, b: any) => b[1] - a[1])
                    .map(([cat, amt]: any, i, arr) => {
                      const meta = CATEGORY_META[cat] || CATEGORY_META.general;
                      const pct = total ? Math.round((amt / total) * 100) : 0;
                      return (
                        <View key={cat} style={[styles.barRow, i === arr.length - 1 && { borderBottomWidth: 0 }]}>
                          <View style={[styles.catIcon, { backgroundColor: meta.color + '22' }]}>
                            <Feather name={meta.icon as any} size={14} color={meta.color} />
                          </View>
                          <View style={{ flex: 1, marginLeft: spacing.sm }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                              <Txt variant="bodyMd" style={{ textTransform: 'capitalize' }}>{cat}</Txt>
                              <Txt variant="bodyMd" style={{ fontWeight: '600' }}>{fmtMoney(amt, cur)}</Txt>
                            </View>
                            <View style={styles.barBg}>
                              <View style={[styles.barFg, { width: `${pct}%`, backgroundColor: meta.color }]} />
                            </View>
                          </View>
                        </View>
                      );
                    })}
                </Card>
              </View>
            ) : null}

            {Object.keys(byGroup).length > 0 ? (
              <View style={{ marginTop: spacing.lg }}>
                <Txt variant="h4">By group</Txt>
                <Card style={{ marginTop: spacing.sm }}>
                  {Object.entries(byGroup).map(([name, amt]: any, i, arr) => (
                    <View
                      key={name}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        paddingVertical: spacing.sm,
                        borderBottomWidth: i === arr.length - 1 ? 0 : 1,
                        borderBottomColor: colors.border,
                      }}
                    >
                      <Txt variant="bodyMd">{name}</Txt>
                      <Txt variant="bodyMd" style={{ fontWeight: '600' }}>{fmtMoney(amt, cur)}</Txt>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  catIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  barBg: { marginTop: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  barFg: { height: 6, borderRadius: 3 },
});
