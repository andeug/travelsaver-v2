import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Share,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import { useTheme } from '../contexts/ThemeContext';

// ── Types ───────────────────────────────────────────────────────────────────

interface ChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

interface ChecklistCategory {
  id: string;
  title: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  items: ChecklistItem[];
}

// ── Default checklist ───────────────────────────────────────────────────────

let nextId = Date.now();
function uid(): string {
  return String(nextId++);
}

function makeItem(label: string): ChecklistItem {
  return { id: uid(), label, completed: false };
}

function buildDefaultChecklist(): ChecklistCategory[] {
  return [
    {
      id: uid(),
      title: 'Documents',
      icon: 'file-document-outline',
      color: COLORS.info,
      items: [
        makeItem('Passport (valid 6+ months)'),
        makeItem('Visa (if required)'),
        makeItem('Travel insurance'),
        makeItem('Flight tickets / confirmation'),
        makeItem('Hotel reservation'),
        makeItem('Copies of important documents'),
      ],
    },
    {
      id: uid(),
      title: 'Health',
      icon: 'heart-pulse',
      color: COLORS.error,
      items: [
        makeItem('Required vaccinations'),
        makeItem('Prescription medications'),
        makeItem('First aid kit'),
        makeItem('Hand sanitizer & masks'),
      ],
    },
    {
      id: uid(),
      title: 'Packing',
      icon: 'bag-suitcase',
      color: COLORS.accent,
      items: [
        makeItem('Clothes for the weather'),
        makeItem('Toiletries'),
        makeItem('Phone charger & power bank'),
        makeItem('Headphones'),
        makeItem('Camera'),
        makeItem('Sunglasses'),
        makeItem('Comfortable shoes'),
      ],
    },
    {
      id: uid(),
      title: 'Finance',
      icon: 'wallet',
      color: COLORS.success,
      items: [
        makeItem('Local currency exchanged'),
        makeItem('Credit/debit cards'),
        makeItem('Budget plan set'),
        makeItem('Notify bank of travel'),
      ],
    },
  ];
}

// ── Destination-based auto items ────────────────────────────────────────────

interface DestParams {
  visaRequired?: string;
  isBeach?: string;
  isAdventure?: string;
  isCold?: string;
}

function autoGenerateItems(params: DestParams): ChecklistCategory[] {
  const cats = buildDefaultChecklist();

  // Add visa reminder to Documents if needed
  if (params.visaRequired === 'true') {
    const docs = cats.find((c) => c.title === 'Documents');
    if (docs && !docs.items.some((i) => i.label.toLowerCase().includes('visa appointment'))) {
      docs.items.push(makeItem('Visa appointment / application'));
    }
  }

  // Beach destination extras
  if (params.isBeach === 'true') {
    const packing = cats.find((c) => c.title === 'Packing');
    if (packing) {
      packing.items.push(makeItem('Sunscreen (SPF 50+)'));
      packing.items.push(makeItem('Swimwear'));
      packing.items.push(makeItem('Beach towel'));
      packing.items.push(makeItem('Waterproof phone pouch'));
    }
  }

  // Adventure destination extras
  if (params.isAdventure === 'true') {
    const packing = cats.find((c) => c.title === 'Packing');
    if (packing) {
      packing.items.push(makeItem('Hiking boots'));
      packing.items.push(makeItem('Rain jacket'));
      packing.items.push(makeItem('Insect repellent'));
      packing.items.push(makeItem('Reusable water bottle'));
    }
  }

  // Cold destination extras
  if (params.isCold === 'true') {
    const packing = cats.find((c) => c.title === 'Packing');
    if (packing) {
      packing.items.push(makeItem('Warm jacket'));
      packing.items.push(makeItem('Thermal layers'));
      packing.items.push(makeItem('Gloves & beanie'));
    }
  }

  return cats;
}

// ── Component ───────────────────────────────────────────────────────────────

export default function ChecklistScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams() as Partial<DestParams & { bookingId: string }>;

  const [categories, setCategories] = useState<ChecklistCategory[]>(() =>
    autoGenerateItems(params)
  );
  const [expandedCat, setExpandedCat] = useState<string | null>(
    categories.length > 0 ? categories[0].id : null
  );

  // ── Stats ──

  const stats = useMemo(() => {
    let total = 0;
    let completed = 0;
    categories.forEach((cat) => {
      cat.items.forEach((item) => {
        total++;
        if (item.completed) completed++;
      });
    });
    return { total, completed, percent: total > 0 ? Math.round((completed / total) * 100) : 0 };
  }, [categories]);

  const [addingToCat, setAddingToCat] = useState<string | null>(null);
  const [newItemLabel, setNewItemLabel] = useState('');

  // ── Toggle item ──

  const toggleItem = useCallback((catId: string, itemId: string) => {
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === catId
          ? {
              ...cat,
              items: cat.items.map((item) =>
                item.id === itemId
                  ? { ...item, completed: !item.completed }
                  : item
              ),
            }
          : cat
      )
    );
  }, []);

  // ── Add item ──

  const addItem = useCallback((catId: string, label: string) => {
    if (!label.trim()) return;
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === catId
          ? { ...cat, items: [...cat.items, makeItem(label.trim())] }
          : cat
      )
    );
    setNewItemLabel('');
    setAddingToCat(null);
  }, []);

  // ── Delete item ──

  const deleteItem = useCallback((catId: string, itemId: string) => {
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === catId
          ? { ...cat, items: cat.items.filter((item) => item.id !== itemId) }
          : cat
      )
    );
  }, []);

  // ── Share ──

  const handleShare = async () => {
    const lines: string[] = ['Travel Checklist', ''];
    categories.forEach((cat) => {
      lines.push(`${cat.title}:`);
      cat.items.forEach((item) => {
        lines.push(`  ${item.completed ? '[x]' : '[ ]'} ${item.label}`);
      });
      lines.push('');
    });
    lines.push(`Progress: ${stats.completed}/${stats.total} (${stats.percent}%)`);
    try {
      await Share.share({ message: lines.join('\n') });
    } catch {
      // user cancelled
    }
  };

  // ── Reset ──

  const handleReset = () => {
    Alert.alert('Reset Checklist', 'Uncheck all items?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: () =>
          setCategories((prev) =>
            prev.map((cat) => ({
              ...cat,
              items: cat.items.map((item) => ({ ...item, completed: false })),
            }))
          ),
      },
    ]);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Travel Checklist</Text>
        <TouchableOpacity onPress={handleShare} style={styles.backButton}>
          <MaterialCommunityIcons name="share-variant" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      {/* Progress bar */}
      <View style={[styles.progressContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.progressHeader}>
          <Text style={[styles.progressTitle, { color: theme.text }]}>
            {stats.completed} of {stats.total} items
          </Text>
          <Text style={[styles.progressPercent, { color: theme.primary }]}>
            {stats.percent}%
          </Text>
        </View>
        <View style={[styles.progressBar, { backgroundColor: theme.border }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: stats.percent === 100 ? theme.success : theme.primary,
                width: `${stats.percent}%`,
              },
            ]}
          />
        </View>
        {stats.percent === 100 && (
          <View style={styles.allDoneRow}>
            <MaterialCommunityIcons name="check-circle" size={18} color={theme.success} />
            <Text style={[styles.allDoneText, { color: theme.success }]}>
              All done! You are ready to travel.
            </Text>
          </View>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        {categories.map((cat) => {
          const isExpanded = expandedCat === cat.id;
          const catCompleted = cat.items.filter((i) => i.completed).length;
          const catTotal = cat.items.length;

          return (
            <View
              key={cat.id}
              style={[styles.catCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <TouchableOpacity
                style={styles.catHeader}
                onPress={() => setExpandedCat(isExpanded ? null : cat.id)}
              >
                <View style={[styles.catIconWrap, { backgroundColor: `${cat.color}20` }]}>
                  <MaterialCommunityIcons name={cat.icon} size={22} color={cat.color} />
                </View>
                <View style={styles.catHeaderText}>
                  <Text style={[styles.catTitle, { color: theme.text }]}>{cat.title}</Text>
                  <Text style={[styles.catCount, { color: theme.textSecondary }]}>
                    {catCompleted}/{catTotal} done
                  </Text>
                </View>
                {catCompleted === catTotal && catTotal > 0 && (
                  <MaterialCommunityIcons name="check-circle" size={20} color={theme.success} />
                )}
                <MaterialCommunityIcons
                  name={isExpanded ? 'chevron-up' : 'chevron-down'}
                  size={24}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>

              {isExpanded && (
                <View style={styles.catBody}>
                  {cat.items.map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.itemRow, { borderColor: theme.border }]}
                      onPress={() => toggleItem(cat.id, item.id)}
                      onLongPress={() => {
                        Alert.alert('Delete Item', `Remove "${item.label}"?`, [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Delete', style: 'destructive', onPress: () => deleteItem(cat.id, item.id) },
                        ]);
                      }}
                      activeOpacity={0.7}
                    >
                      <MaterialCommunityIcons
                        name={item.completed ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                        size={24}
                        color={item.completed ? theme.success : theme.textSecondary}
                      />
                      <Text
                        style={[
                          styles.itemLabel,
                          { color: theme.text },
                          item.completed && styles.itemLabelCompleted,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}

                  {/* Add new item */}
                  {addingToCat === cat.id ? (
                    <View style={[styles.addItemRow, { borderColor: theme.border }]}>
                      <TextInput
                        style={[styles.addItemInput, { color: theme.text, borderColor: theme.border }]}
                        placeholder="New item..."
                        placeholderTextColor={theme.textSecondary}
                        value={newItemLabel}
                        onChangeText={setNewItemLabel}
                        autoFocus
                        onSubmitEditing={() => addItem(cat.id, newItemLabel)}
                        returnKeyType="done"
                      />
                      <TouchableOpacity
                        style={[styles.addItemConfirmBtn, { backgroundColor: COLORS.primary }]}
                        onPress={() => addItem(cat.id, newItemLabel)}
                      >
                        <MaterialCommunityIcons name="check" size={18} color={COLORS.white} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.addItemCancelBtn, { borderColor: theme.border }]}
                        onPress={() => { setAddingToCat(null); setNewItemLabel(''); }}
                      >
                        <MaterialCommunityIcons name="close" size={18} color={theme.textSecondary} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.addItemBtn}
                      onPress={() => { setAddingToCat(cat.id); setNewItemLabel(''); }}
                    >
                      <MaterialCommunityIcons name="plus-circle-outline" size={20} color={COLORS.primary} />
                      <Text style={[styles.addItemBtnText, { color: COLORS.primary }]}>Add item</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          );
        })}

        {/* Reset button */}
        <TouchableOpacity
          style={[styles.resetBtn, { borderColor: theme.error }]}
          onPress={handleReset}
        >
          <MaterialCommunityIcons name="refresh" size={18} color={theme.error} />
          <Text style={[styles.resetBtnText, { color: theme.error }]}>Reset Checklist</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700' },

  // Progress
  progressContainer: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    ...SHADOWS.small,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressTitle: { fontSize: 15, fontWeight: '600' },
  progressPercent: { fontSize: 16, fontWeight: '700' },
  progressBar: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  allDoneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  allDoneText: { fontSize: 13, fontWeight: '600' },

  // Category card
  catCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  catIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  catHeaderText: { flex: 1 },
  catTitle: { fontSize: 16, fontWeight: '700' },
  catCount: { fontSize: 12, marginTop: 2 },
  catBody: { paddingHorizontal: 14, paddingBottom: 8 },

  // Item row
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  itemLabel: { flex: 1, fontSize: 15 },
  itemLabelCompleted: { textDecorationLine: 'line-through', opacity: 0.5 },

  // Add item
  addItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  addItemBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  addItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  addItemInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 8,
  },
  addItemConfirmBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addItemCancelBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Reset button
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 20,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  resetBtnText: { fontSize: 14, fontWeight: '600' },
});
