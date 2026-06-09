import { useEffect, useMemo, useState } from 'react';
import {
  View, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform,
  ActivityIndicator, Alert, TextInput, FlatList, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Txt } from '@/src/components/Txt';
import { Card } from '@/src/components/Card';
import { Avatar } from '@/src/components/Avatar';
import { Button } from '@/src/components/Button';
import { Input } from '@/src/components/Input';
import { CurrencyPicker } from '@/src/components/CurrencyPicker';
import { colors, spacing, radii, symbolOf, CATEGORY_META } from '@/src/theme';
import { api } from '@/src/api';
import { useAuth } from '@/src/auth';

const CATEGORIES = Object.keys(CATEGORY_META);
const SPLIT_METHODS: { key: 'equal' | 'exact' | 'percentage' | 'shares'; label: string }[] = [
  { key: 'equal', label: 'Equal' },
  { key: 'exact', label: 'Exact' },
  { key: 'percentage', label: 'Percent' },
  { key: 'shares', label: 'Shares' },
];

export default function NewExpense() {
  const params = useLocalSearchParams<{ group_id?: string; expense_id?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const isEditMode = !!params.expense_id;
  const [groups, setGroups] = useState<any[]>([]);
  const [groupId, setGroupId] = useState<string | null>(params.group_id || null);
  const [group, setGroup] = useState<any | null>(null);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [category, setCategory] = useState('general');
  const [paidBy, setPaidBy] = useState<string | null>(user?.id || null);
  const [split, setSplit] = useState<'equal' | 'exact' | 'percentage' | 'shares'>('equal');
  const [participants, setParticipants] = useState<string[]>([]);
  const [exactShares, setExactShares] = useState<Record<string, string>>({});
  const [pctShares, setPctShares] = useState<Record<string, string>>({});
  const [sharesInput, setSharesInput] = useState<Record<string, string>>({});
  const [aiBusy, setAiBusy] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [scanMenuOpen, setScanMenuOpen] = useState(false);
  const [recurring, setRecurring] = useState(false);
  const [cadence, setCadence] = useState<'weekly' | 'monthly'>('monthly');
  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  useEffect(() => {
    api.groups().then((g) => {
      setGroups(g || []);
      if (!groupId && g?.length) {
        setGroupId(g[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!groupId) return;
    api.group(groupId).then((g) => {
      setGroup(g);
      setCurrency(g.currency);
      setParticipants(g.members);
      setPaidBy(user?.id || g.members[0]);
    });
  }, [groupId]);

  // Pre-fill form in edit mode
  useEffect(() => {
    if (!params.expense_id) return;
    api.expense(params.expense_id).then((e) => {
      setGroupId(e.group_id);
      setAmount(String(e.amount));
      setDescription(e.description);
      setCurrency(e.currency);
      setCategory(e.category || 'general');
      setPaidBy(e.paid_by);
      setSplit(e.split_method || 'equal');
      if (e.split_method === 'equal') {
        setParticipants((e.splits || []).map((s: any) => s.user_id));
      } else if (e.split_method === 'exact') {
        const map: Record<string, string> = {};
        (e.splits || []).forEach((s: any) => { map[s.user_id] = String(s.amount); });
        setExactShares(map);
      } else if (e.split_method === 'percentage') {
        // Backend stored amounts; recalculate percentages
        const total = (e.splits || []).reduce((acc: number, s: any) => acc + s.amount, 0);
        const map: Record<string, string> = {};
        (e.splits || []).forEach((s: any) => { map[s.user_id] = total > 0 ? String(Math.round(s.amount / total * 100)) : '0'; });
        setPctShares(map);
      } else if (e.split_method === 'shares') {
        const map: Record<string, string> = {};
        (e.splits || []).forEach((s: any) => { map[s.user_id] = String(s.amount); });
        setSharesInput(map);
      }
    }).catch(() => {});
  }, [params.expense_id]);

  // Fetch comments in edit mode
  useEffect(() => {
    if (!params.expense_id) return;
    api.comments(params.expense_id).then((c) => setComments(c || [])).catch(() => {});
  }, [params.expense_id]);

  const sendComment = async () => {
    const text = commentText.trim();
    if (!text || !params.expense_id) return;
    setCommentBusy(true);
    try {
      const created = await api.addComment(params.expense_id, text);
      setComments((prev) => [...prev, created]);
      setCommentText('');
    } catch (e: any) {
      Alert.alert('Failed', e.message || 'Could not add comment');
    } finally {
      setCommentBusy(false);
    }
  };

  const amountNum = parseFloat(amount.replace(',', '.')) || 0;

  const memberById = (uid: string) =>
    (group?.member_profiles || []).find((m: any) => m.id === uid);

  const toggleParticipant = (uid: string) => {
    setParticipants((prev) =>
      prev.includes(uid) ? prev.filter((u) => u !== uid) : [...prev, uid]
    );
  };

  const aiCategorize = async () => {
    if (!description.trim()) {
      Alert.alert('Add a description first');
      return;
    }
    setAiBusy(true);
    try {
      const r = await api.categorize(description, amountNum);
      setCategory(r.category);
    } catch (e: any) {
      Alert.alert('AI', e.message || 'Could not categorize');
    } finally {
      setAiBusy(false);
    }
  };

  const pickAndScanReceipt = async (useCamera: boolean) => {
    setScanMenuOpen(false);
    try {
      let result;
      if (useCamera) {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission needed', 'Camera access is required to scan receipts.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.7,
          base64: true,
        });
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission needed', 'Photo library access is required to pick a receipt.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.7,
          base64: true,
        });
      }

      if (result.canceled || !result.assets?.[0]?.base64) return;

      const asset = result.assets[0];
      const mimeType = asset.mimeType || 'image/jpeg';

      setOcrBusy(true);
      try {
        const ocr = await api.ocrReceipt(asset.base64!, mimeType);
        if (ocr.description) setDescription(ocr.description);
        if (ocr.amount > 0) setAmount(String(ocr.amount));
        if (ocr.currency) setCurrency(ocr.currency);
        if (ocr.category) setCategory(ocr.category);
        Alert.alert('Receipt scanned', 'Details filled in — review and adjust before saving.');
      } catch (e: any) {
        Alert.alert('Scan failed', e.message || 'Could not read the receipt. Please fill in manually.');
      } finally {
        setOcrBusy(false);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Something went wrong');
    }
  };

  const submit = async () => {
    if (!groupId || !group || amountNum <= 0 || !description.trim() || !paidBy) {
      Alert.alert('Missing info', 'Group, amount, description and payer are required.');
      return;
    }
    let body: any = {
      group_id: groupId,
      description: description.trim(),
      amount: amountNum,
      currency,
      category,
      paid_by: paidBy,
      split_method: split,
    };
    if (split === 'equal') {
      if (participants.length === 0) return Alert.alert('Pick participants');
      body.participants = participants;
    } else if (split === 'exact') {
      const shares = (Object.entries(exactShares) as [string, string][])
        .filter(([_, v]) => parseFloat(v) > 0)
        .map(([uid, v]) => ({ user_id: uid, amount: parseFloat(v) }));
      if (shares.length === 0) return Alert.alert('Add exact amounts');
      body.shares = shares;
    } else if (split === 'percentage') {
      const shares = (Object.entries(pctShares) as [string, string][])
        .filter(([_, v]) => parseFloat(v) > 0)
        .map(([uid, v]) => ({ user_id: uid, amount: parseFloat(v) }));
      if (shares.length === 0) return Alert.alert('Add percentages');
      body.shares = shares;
    } else if (split === 'shares') {
      const shares = (Object.entries(sharesInput) as [string, string][])
        .filter(([_, v]) => parseFloat(v) > 0)
        .map(([uid, v]) => ({ user_id: uid, amount: parseFloat(v) }));
      if (shares.length === 0) return Alert.alert('Add share counts');
      body.shares = shares;
    }

    setLoading(true);
    try {
      if (isEditMode && params.expense_id) {
        await api.updateExpense(params.expense_id, body);
      } else {
        await api.createExpense(body);
        if (recurring) {
          try {
            await api.createRecurring({ ...body, cadence });
          } catch (re: any) {
            Alert.alert('Recurring not set up', re.message || 'The expense was saved, but the recurring schedule could not be created.');
          }
        }
      }
      router.back();
    } catch (e: any) {
      Alert.alert('Failed', e.message || isEditMode ? 'Could not update expense' : 'Could not create expense');
    } finally {
      setLoading(false);
    }
  };

  const meta = CATEGORY_META[category] || CATEGORY_META.general;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn} testID="new-expense-back">
            <Feather name="x" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Txt variant="h4">{isEditMode ? 'Edit expense' : 'Add expense'}</Txt>
          {/* Receipt scan button */}
          <TouchableOpacity
            onPress={() => setScanMenuOpen(true)}
            style={styles.iconBtn}
            testID="new-expense-scan-receipt"
            disabled={ocrBusy || isEditMode}
            accessibilityLabel="Scan receipt"
            accessibilityRole="button"
          >
            {ocrBusy
              ? <ActivityIndicator size="small" color={colors.aiAccent} />
              : <Feather name="camera" size={22} color={colors.aiAccent} />
            }
          </TouchableOpacity>
        </View>

        {/* OCR busy overlay banner */}
        {ocrBusy && (
          <View style={styles.ocrBanner}>
            <ActivityIndicator size="small" color={colors.textInverse} />
            <Txt variant="bodySm" color={colors.textInverse} style={{ marginLeft: spacing.sm }}>
              Scanning receipt with AI…
            </Txt>
          </View>
        )}

        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {/* Group selector */}
          {groups.length > 0 ? (
            <TouchableOpacity onPress={() => setGroupPickerOpen((v) => !v)} style={styles.groupSelector} testID="new-expense-group">
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
                  <Feather name="users" size={18} color={colors.primary} />
                </View>
                <View style={{ marginLeft: spacing.md }}>
                  <Txt variant="bodySm" color={colors.textSecondary}>Group</Txt>
                  <Txt variant="bodyLg" style={{ fontWeight: '600' }}>{group?.name || 'Pick a group'}</Txt>
                </View>
              </View>
              <Feather name="chevron-down" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          ) : (
            <Card>
              <Txt variant="bodyMd">You don't have any groups yet.</Txt>
              <Button title="Create group" variant="secondary" onPress={() => router.replace('/groups/new')} fullWidth style={{ marginTop: spacing.sm }} />
            </Card>
          )}

          {groupPickerOpen ? (
            <Card style={{ marginTop: spacing.xs }}>
              {groups.map((g) => (
                <TouchableOpacity
                  key={g.id}
                  onPress={() => { setGroupId(g.id); setGroupPickerOpen(false); }}
                  style={{ paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between' }}
                  testID={`new-expense-pick-group-${g.id}`}
                >
                  <Txt variant="bodyLg">{g.name}</Txt>
                  {g.id === groupId ? <Feather name="check" color={colors.primary} size={18} /> : null}
                </TouchableOpacity>
              ))}
            </Card>
          ) : null}

          {/* Amount + currency */}
          <View style={styles.amountRow}>
            <TouchableOpacity onPress={() => setPickerOpen(true)} style={styles.currencyChip} testID="new-expense-currency">
              <Txt variant="h2">{symbolOf(currency)}</Txt>
              <Txt variant="bodySm" color={colors.textSecondary} style={{ marginLeft: 4 }}>{currency}</Txt>
            </TouchableOpacity>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.textTertiary}
              style={styles.amountInput}
              testID="new-expense-amount"
            />
          </View>

          {/* Description with AI button */}
          <View style={{ marginTop: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <Txt variant="bodySm" color={colors.textSecondary}>What's it for?</Txt>
              <TouchableOpacity onPress={aiCategorize} disabled={aiBusy} testID="new-expense-ai-categorize">
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {aiBusy ? <ActivityIndicator size="small" color={colors.aiAccent} /> : <Feather name="zap" size={14} color={colors.aiAccent} />}
                  <Txt variant="bodySm" color={colors.aiAccent} style={{ marginLeft: 4, fontWeight: '700' }}>AI categorize</Txt>
                </View>
              </TouchableOpacity>
            </View>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Dinner, groceries, taxi…"
              placeholderTextColor={colors.textTertiary}
              style={styles.desc}
              testID="new-expense-desc"
            />
          </View>

          {/* Category */}
          <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: spacing.md, marginBottom: 6 }}>Category</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: spacing.lg }}>
            {CATEGORIES.map((c) => {
              const m = CATEGORY_META[c];
              const selected = c === category;
              return (
                <TouchableOpacity
                  key={c}
                  onPress={() => setCategory(c)}
                  style={[styles.catPill, selected && { backgroundColor: m.color + '22', borderColor: m.color }]}
                  testID={`new-expense-cat-${c}`}
                >
                  <Feather name={m.icon as any} size={14} color={m.color} />
                  <Txt variant="bodySm" style={{ marginLeft: 6, textTransform: 'capitalize', fontWeight: '600' }} color={selected ? m.color : colors.textPrimary}>
                    {c}
                  </Txt>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Paid by */}
          {group ? (
            <>
              <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: spacing.md, marginBottom: 6 }}>Paid by</Txt>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {(group.member_profiles || []).map((m: any) => (
                  <TouchableOpacity
                    key={m.id}
                    onPress={() => setPaidBy(m.id)}
                    style={[styles.memberPill, paidBy === m.id && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                    testID={`new-expense-paidby-${m.id}`}
                  >
                    <Avatar name={m.name} color={m.avatar_color} size={20} />
                    <Txt variant="bodySm" color={paidBy === m.id ? colors.textInverse : colors.textPrimary} style={{ marginLeft: 6, fontWeight: '600' }}>
                      {m.id === user?.id ? 'You' : m.name.split(' ')[0]}
                    </Txt>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Split method */}
              <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: spacing.md, marginBottom: 6 }}>Split method</Txt>
              <View style={styles.tabs}>
                {SPLIT_METHODS.map((s) => (
                  <TouchableOpacity
                    key={s.key}
                    onPress={() => setSplit(s.key)}
                    style={[styles.splitTab, split === s.key && styles.splitTabActive]}
                    testID={`new-expense-split-${s.key}`}
                  >
                    <Txt variant="bodyMd" color={split === s.key ? colors.textInverse : colors.textPrimary} style={{ fontWeight: '600' }}>
                      {s.label}
                    </Txt>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Split rows */}
              <Card style={{ marginTop: spacing.sm }}>
                {(group.member_profiles || []).map((m: any) => {
                  if (split === 'equal') {
                    const checked = participants.includes(m.id);
                    return (
                      <TouchableOpacity
                        key={m.id}
                        onPress={() => toggleParticipant(m.id)}
                        style={styles.splitRow}
                        testID={`new-expense-participant-${m.id}`}
                      >
                        <Avatar name={m.name} color={m.avatar_color} size={32} />
                        <Txt variant="bodyLg" style={{ flex: 1, marginLeft: spacing.sm }}>
                          {m.id === user?.id ? 'You' : m.name}
                        </Txt>
                        <Feather
                          name={checked ? 'check-circle' : 'circle'}
                          size={22}
                          color={checked ? colors.primary : colors.textTertiary}
                        />
                      </TouchableOpacity>
                    );
                  }
                  if (split === 'exact') {
                    return (
                      <View key={m.id} style={styles.splitRow}>
                        <Avatar name={m.name} color={m.avatar_color} size={32} />
                        <Txt variant="bodyLg" style={{ flex: 1, marginLeft: spacing.sm }}>
                          {m.id === user?.id ? 'You' : m.name}
                        </Txt>
                        <TextInput
                          value={exactShares[m.id] || ''}
                          onChangeText={(v) => setExactShares((p) => ({ ...p, [m.id]: v }))}
                          keyboardType="decimal-pad"
                          placeholder="0.00"
                          placeholderTextColor={colors.textTertiary}
                          style={styles.splitInput}
                          testID={`new-expense-exact-${m.id}`}
                        />
                      </View>
                    );
                  }
                  if (split === 'percentage') {
                    return (
                      <View key={m.id} style={styles.splitRow}>
                        <Avatar name={m.name} color={m.avatar_color} size={32} />
                        <Txt variant="bodyLg" style={{ flex: 1, marginLeft: spacing.sm }}>
                          {m.id === user?.id ? 'You' : m.name}
                        </Txt>
                        <TextInput
                          value={pctShares[m.id] || ''}
                          onChangeText={(v) => setPctShares((p) => ({ ...p, [m.id]: v }))}
                          keyboardType="decimal-pad"
                          placeholder="0"
                          placeholderTextColor={colors.textTertiary}
                          style={styles.splitInput}
                          testID={`new-expense-pct-${m.id}`}
                        />
                        <Txt variant="bodyLg" color={colors.textSecondary} style={{ marginLeft: 4 }}>%</Txt>
                      </View>
                    );
                  }
                  // shares
                  const totalShares = Object.values(sharesInput).reduce((acc, v) => acc + (parseFloat(v) || 0), 0);
                  const myShares = parseFloat(sharesInput[m.id] || '0') || 0;
                  const myAmt = totalShares > 0 ? (myShares / totalShares * amountNum).toFixed(2) : '0.00';
                  return (
                    <View key={m.id} style={styles.splitRow}>
                      <Avatar name={m.name} color={m.avatar_color} size={32} />
                      <View style={{ flex: 1, marginLeft: spacing.sm }}>
                        <Txt variant="bodyLg">{m.id === user?.id ? 'You' : m.name}</Txt>
                        {myShares > 0 && <Txt variant="bodySm" color={colors.textSecondary}>{symbolOf(currency)}{myAmt}</Txt>}
                      </View>
                      <TextInput
                        value={sharesInput[m.id] || ''}
                        onChangeText={(v) => setSharesInput((p) => ({ ...p, [m.id]: v }))}
                        keyboardType="decimal-pad"
                        placeholder="1"
                        placeholderTextColor={colors.textTertiary}
                        style={styles.splitInput}
                        testID={`new-expense-shares-${m.id}`}
                      />
                      <Txt variant="bodySm" color={colors.textSecondary} style={{ marginLeft: 4 }}>shares</Txt>
                    </View>
                  );
                })}
              </Card>
            </>
          ) : null}

          {/* Recurring toggle (create mode only) */}
          {!isEditMode && group ? (
            <View style={{ marginTop: spacing.lg }}>
              <TouchableOpacity
                onPress={() => setRecurring((v) => !v)}
                style={styles.recurringRow}
                testID="new-expense-recurring-toggle"
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                  <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft }]}>
                    <Feather name="repeat" size={18} color={colors.primary} />
                  </View>
                  <Txt variant="bodyLg" style={{ marginLeft: spacing.md, fontWeight: '600' }}>Make this recurring</Txt>
                </View>
                <Feather
                  name={recurring ? 'check-circle' : 'circle'}
                  size={22}
                  color={recurring ? colors.primary : colors.textTertiary}
                />
              </TouchableOpacity>

              {recurring ? (
                <>
                  <Txt variant="bodySm" color={colors.textSecondary} style={{ marginTop: spacing.md, marginBottom: 6 }}>Repeats</Txt>
                  <View style={styles.tabs}>
                    {(['weekly', 'monthly'] as const).map((c) => (
                      <TouchableOpacity
                        key={c}
                        onPress={() => setCadence(c)}
                        style={[styles.splitTab, cadence === c && styles.splitTabActive]}
                        testID={`new-expense-cadence-${c}`}
                      >
                        <Txt variant="bodyMd" color={cadence === c ? colors.textInverse : colors.textPrimary} style={{ fontWeight: '600', textTransform: 'capitalize' }}>
                          {c}
                        </Txt>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {/* Comments thread (edit mode only) */}
          {isEditMode && params.expense_id ? (
            <View style={{ marginTop: spacing.lg }}>
              <Txt variant="h4" style={{ marginBottom: spacing.sm }}>Comments</Txt>
              <Card>
                {comments.length === 0 ? (
                  <Txt variant="bodyMd" color={colors.textSecondary} style={{ paddingVertical: spacing.sm }}>No comments yet</Txt>
                ) : (
                  comments.map((c, i) => (
                    <View
                      key={c.id || i}
                      style={[styles.commentRow, i === comments.length - 1 && { borderBottomWidth: 0 }]}
                      testID={`new-expense-comment-${c.id || i}`}
                    >
                      <Avatar name={c.user_name} color={c.avatar_color} size={32} />
                      <View style={{ flex: 1, marginLeft: spacing.sm }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Txt variant="bodyMd" style={{ fontWeight: '600' }}>{c.user_name}</Txt>
                          <Txt variant="bodySm" color={colors.textTertiary}>
                            {c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}
                          </Txt>
                        </View>
                        <Txt variant="bodyMd" color={colors.textPrimary}>{c.body}</Txt>
                      </View>
                    </View>
                  ))
                )}
                <View style={styles.commentInputRow}>
                  <View style={{ flex: 1 }}>
                    <Input
                      value={commentText}
                      onChangeText={setCommentText}
                      placeholder="Add a comment…"
                      testID="new-expense-comment-input"
                    />
                  </View>
                  <Button
                    title="Send"
                    onPress={sendComment}
                    loading={commentBusy}
                    style={{ marginLeft: spacing.sm, marginBottom: spacing.md }}
                    testID="new-expense-comment-send"
                  />
                </View>
              </Card>
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <Button title={isEditMode ? 'Save changes' : 'Save expense'} onPress={submit} loading={loading} fullWidth testID="new-expense-submit" />
        </View>
      </KeyboardAvoidingView>

      <CurrencyPicker value={currency} onChange={setCurrency} open={pickerOpen} onClose={() => setPickerOpen(false)} />

      {/* Receipt scan source picker */}
      <Modal
        visible={scanMenuOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setScanMenuOpen(false)}
      >
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setScanMenuOpen(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Txt variant="h4" style={{ marginBottom: spacing.lg }}>Scan receipt</Txt>
            <TouchableOpacity style={styles.sheetRow} onPress={() => pickAndScanReceipt(true)}>
              <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft, marginRight: spacing.md }]}>
                <Feather name="camera" size={20} color={colors.primary} />
              </View>
              <View>
                <Txt variant="bodyLg" style={{ fontWeight: '600' }}>Take a photo</Txt>
                <Txt variant="bodySm" color={colors.textSecondary}>Use camera to capture receipt</Txt>
              </View>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetRow} onPress={() => pickAndScanReceipt(false)}>
              <View style={[styles.iconBubble, { backgroundColor: colors.primarySoft, marginRight: spacing.md }]}>
                <Feather name="image" size={20} color={colors.primary} />
              </View>
              <View>
                <Txt variant="bodyLg" style={{ fontWeight: '600' }}>Choose from library</Txt>
                <Txt variant="bodySm" color={colors.textSecondary}>Pick an existing receipt photo</Txt>
              </View>
            </TouchableOpacity>
            <Button title="Cancel" variant="secondary" onPress={() => setScanMenuOpen(false)} fullWidth style={{ marginTop: spacing.md }} />
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  iconBubble: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  groupSelector: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.paper, padding: spacing.md, borderRadius: radii.xl,
    borderWidth: 1, borderColor: colors.border,
  },
  amountRow: {
    flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg,
    backgroundColor: colors.paper, borderRadius: radii.xl, padding: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  currencyChip: {
    flexDirection: 'row', alignItems: 'center', paddingRight: spacing.sm,
    borderRightWidth: 1, borderRightColor: colors.border, marginRight: spacing.sm,
  },
  amountInput: {
    flex: 1, fontSize: 32, fontWeight: '700', color: colors.textPrimary, padding: 0,
  },
  desc: {
    backgroundColor: colors.paper, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: colors.textPrimary,
  },
  catPill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.paper, marginRight: 8,
  },
  memberPill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.paper, marginRight: 8,
  },
  tabs: { flexDirection: 'row', backgroundColor: colors.primarySoft, borderRadius: radii.pill, padding: 4 },
  splitTab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: radii.pill },
  splitTabActive: { backgroundColor: colors.primary },
  splitRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  splitInput: {
    minWidth: 90, textAlign: 'right',
    backgroundColor: colors.bg, borderRadius: radii.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 16, color: colors.textPrimary,
  },
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.lg,
    backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border,
  },
  ocrBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.aiAccent, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg,
  },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl,
    padding: spacing.lg, paddingBottom: 40,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', marginBottom: spacing.md,
  },
  sheetRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  recurringRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.paper, padding: spacing.md, borderRadius: radii.xl,
    borderWidth: 1, borderColor: colors.border,
  },
  commentRow: {
    flexDirection: 'row', alignItems: 'flex-start',
    paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  commentInputRow: {
    flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.sm,
  },
});
