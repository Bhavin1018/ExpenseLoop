import { useCallback, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { colors, spacing, radii, fmtMoney, symbolOf, CATEGORY_META } from '@/src/theme';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthAbbr(ym: string): string {
  // ym is 'YYYY-MM'
  const m = parseInt((ym || '').split('-')[1], 10);
  return MONTHS[(m - 1) % 12] || ym;
}

function DeltaChip({ pct, style }: { pct: number | null | undefined; style?: any }) {
  if (pct === null || pct === undefined) return null;
  const up = pct > 0;
  const flat = pct === 0;
  // spending up = bad (red/owe), spending down = good (green/owed)
  const color = flat ? colors.textTertiary : up ? colors.owe : colors.owed;
  const arrow = flat ? '–' : up ? '▲' : '▼';
  return (
    <View style={[styles.chip, { backgroundColor: color + '1A' }, style]}>
      <Txt variant="bodySm" color={color} style={{ fontWeight: '700' }}>
        {arrow} {Math.abs(Math.round(pct))}%
      </Txt>
    </View>
  );
}

export default function InsightsScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // drill-down modal state
  const [drillCat, setDrillCat] = useState<string | null>(null);
  const [drillItems, setDrillItems] = useState<any[] | null>(null);
  const [drillLoading, setDrillLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const d = await api.insightsV2();
      setData(d);
    } catch {
      setData({
        currency: user?.default_currency || 'USD',
        this_month: 0,
        last_month: 0,
        delta_pct: null,
        forecast: 0,
        by_category: {},
        category_deltas: {},
        trend: [],
        insights: [],
      });
    } finally {
      setLoading(false);
    }
  }, [user?.default_currency]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const openDrill = useCallback(async (cat: string) => {
    setDrillCat(cat);
    setDrillItems(null);
    setDrillLoading(true);
    try {
      const items = await api.expensesByCategory(cat, 60);
      setDrillItems(items || []);
    } catch {
      setDrillItems([]);
    } finally {
      setDrillLoading(false);
    }
  }, []);

  const closeDrill = useCallback(() => {
    setDrillCat(null);
    setDrillItems(null);
  }, []);

  const cur = data?.currency || user?.default_currency || 'USD';
  const thisMonth = data?.this_month || 0;
  const deltaPct = data?.delta_pct;
  const forecast = data?.forecast || 0;
  const byCat: Record<string, number> = data?.by_category || {};
  const catDeltas: Record<string, any> = data?.category_deltas || {};
  const trend: any[] = data?.trend || [];
  const insights: any[] = data?.insights || [];

  const catEntries = Object.entries(byCat).sort((a: any, b: any) => b[1] - a[1]);
  const catMax = catEntries.length ? Math.max(...catEntries.map(([, v]: any) => v as number)) : 0;
  const trendMax = trend.length ? Math.max(...trend.map((t) => t.total || 0)) : 0;

  const isEmpty = thisMonth === 0 && catEntries.length === 0 && trend.length === 0;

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
        <Txt variant="h2">Insights</Txt>
        <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>
          Your spending, decoded.
        </Txt>

        {loading ? (
          <View style={{ marginTop: spacing.xl, alignItems: 'center' }}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : isEmpty ? (
          <Card style={{ marginTop: spacing.lg, alignItems: 'center', paddingVertical: spacing.xl }} testID="insights-empty">
            <View style={[styles.emptyIcon]}>
              <Feather name="bar-chart-2" size={26} color={colors.primary} />
            </View>
            <Txt variant="h4" style={{ marginTop: spacing.md }}>No spending yet</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4, textAlign: 'center' }}>
              Add a few expenses and we&apos;ll surface trends, forecasts, and smart takeaways here.
            </Txt>
          </Card>
        ) : (
          <>
            {/* 1. HERO */}
            <Card variant="ai" style={{ marginTop: spacing.lg }} testID="insights-hero">
              <Txt variant="overline" color={colors.aiAccent}>This month</Txt>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                <Txt variant="h1" testID="insights-this-month">{fmtMoney(thisMonth, cur)}</Txt>
                <DeltaChip pct={deltaPct} style={{ marginLeft: spacing.sm }} />
              </View>
              <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: 4 }}>
                On track for ~{fmtMoney(forecast, cur)}
              </Txt>
            </Card>

            {/* 2. 6-MONTH TREND */}
            {trend.length > 0 ? (
              <View style={{ marginTop: spacing.lg }}>
                <Txt variant="h4">6-month trend</Txt>
                <Card style={{ marginTop: spacing.sm }} testID="insights-trend">
                  <View style={styles.trendRow}>
                    {trend.map((t: any, i: number) => {
                      const isLast = i === trend.length - 1;
                      const h = trendMax > 0 ? Math.max(6, Math.round((t.total / trendMax) * 100)) : 6;
                      return (
                        <View key={`${t.month}-${i}`} style={styles.trendCol}>
                          <View style={styles.trendBarTrack}>
                            <View
                              style={{
                                height: `${h}%`,
                                width: '100%',
                                borderRadius: radii.sm,
                                backgroundColor: isLast ? colors.primary : colors.primarySoft,
                              }}
                            />
                          </View>
                          <Txt
                            variant="bodySm"
                            color={isLast ? colors.primary : colors.textTertiary}
                            style={{ marginTop: 6 }}
                          >
                            {monthAbbr(t.month)}
                          </Txt>
                        </View>
                      );
                    })}
                  </View>
                </Card>
              </View>
            ) : null}

            {/* 3. CATEGORY BREAKDOWN */}
            {catEntries.length > 0 ? (
              <View style={{ marginTop: spacing.lg }}>
                <Txt variant="h4">By category</Txt>
                <Card style={{ marginTop: spacing.sm }} testID="insights-categories">
                  {catEntries.map(([cat, amt]: any, i, arr) => {
                    const meta = CATEGORY_META[cat] || CATEGORY_META.general;
                    const pct = catMax ? Math.round((amt / catMax) * 100) : 0;
                    const cd = catDeltas[cat];
                    return (
                      <TouchableOpacity
                        key={cat}
                        activeOpacity={0.6}
                        onPress={() => openDrill(cat)}
                        style={[styles.barRow, i === arr.length - 1 && { borderBottomWidth: 0 }]}
                        testID={`insights-cat-${cat}`}
                      >
                        <View style={[styles.catIcon, { backgroundColor: meta.color + '22' }]}>
                          <Feather name={meta.icon as any} size={14} color={meta.color} />
                        </View>
                        <View style={{ flex: 1, marginLeft: spacing.sm }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }}>
                              <Txt variant="bodyMd" style={{ textTransform: 'capitalize' }}>{cat}</Txt>
                              {cd ? <DeltaChip pct={cd.delta_pct} style={{ marginLeft: spacing.xs }} /> : null}
                            </View>
                            <Txt variant="bodyMd" style={{ fontWeight: '600' }}>{fmtMoney(amt, cur)}</Txt>
                          </View>
                          <View style={styles.barBg}>
                            <View style={[styles.barFg, { width: `${pct}%`, backgroundColor: meta.color }]} />
                          </View>
                        </View>
                        <Feather name="chevron-right" size={16} color={colors.textTertiary} style={{ marginLeft: spacing.xs }} />
                      </TouchableOpacity>
                    );
                  })}
                </Card>
              </View>
            ) : null}

            {/* 5. AI INSIGHTS */}
            {insights.length > 0 ? (
              <View style={{ marginTop: spacing.lg }}>
                <Txt variant="h4">Smart takeaways</Txt>
                {insights.map((it: any, i: number) => (
                  <Card key={i} variant="ai" style={{ marginTop: spacing.sm }} testID={`insight-card-${i}`}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Feather name="zap" size={16} color={colors.aiAccent} />
                      <Txt variant="h4" style={{ marginLeft: 6 }}>{it.title}</Txt>
                    </View>
                    <Txt variant="bodyMd" color={colors.textSecondary} style={{ marginTop: 4 }}>{it.body}</Txt>
                  </Card>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* 4. DRILL-DOWN MODAL */}
      <Modal visible={!!drillCat} animationType="slide" transparent onRequestClose={closeDrill}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Txt variant="h3" style={{ textTransform: 'capitalize' }}>{drillCat || ''}</Txt>
              <TouchableOpacity onPress={closeDrill} testID="drill-close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Feather name="x" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: 2 }}>
              Last 60 days
            </Txt>

            {drillLoading ? (
              <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : (drillItems && drillItems.length > 0) ? (
              <ScrollView style={{ marginTop: spacing.md, maxHeight: 420 }}>
                {drillItems.map((e: any, i: number) => (
                  <View
                    key={e.id ?? i}
                    style={[styles.drillRow, i === drillItems.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1, paddingRight: spacing.sm }}>
                      <Txt variant="bodyMd" style={{ fontWeight: '600' }} numberOfLines={1}>
                        {e.description || 'Expense'}
                      </Txt>
                      <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: 2 }}>
                        {e.date ? new Date(e.date).toLocaleDateString() : ''}
                        {e.your_share != null ? ` · your share ${fmtMoney(e.your_share, e.currency || cur)}` : ''}
                      </Txt>
                    </View>
                    <Txt variant="h4">{fmtMoney(e.amount || 0, e.currency || cur)}</Txt>
                  </View>
                ))}
              </ScrollView>
            ) : (
              <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
                <Txt variant="bodyMd" color={colors.textSecondary}>No expenses in this category.</Txt>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  chip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radii.pill },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 140 },
  trendCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  trendBarTrack: { width: '60%', height: 110, justifyContent: 'flex-end' },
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
  backdrop: { flex: 1, backgroundColor: 'rgba(17,24,18,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: spacing.md },
  drillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
});
