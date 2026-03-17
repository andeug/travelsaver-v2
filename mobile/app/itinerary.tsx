import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
  Share,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { COLORS, SHADOWS } from '../constants/colors';
import { useTheme } from '../contexts/ThemeContext';
import {
  ItineraryService,
  ItineraryDay,
  ItineraryActivity,
  ActivityCategory,
} from '../services/itinerary';

// ── Helpers ─────────────────────────────────────────────────────────────────

let nextId = Date.now();
function uid(): string {
  return String(nextId++);
}

const CATEGORY_ICONS: Record<ActivityCategory, keyof typeof MaterialCommunityIcons.glyphMap> = {
  sightseeing: 'binoculars',
  dining: 'silverware-fork-knife',
  transport: 'car',
  adventure: 'hiking',
  rest: 'bed',
};

const CATEGORY_COLORS: Record<ActivityCategory, string> = {
  sightseeing: COLORS.info,
  dining: COLORS.accent,
  transport: COLORS.secondary,
  adventure: COLORS.success,
  rest: COLORS.primaryLight,
};

const ALL_CATEGORIES: ActivityCategory[] = [
  'sightseeing',
  'dining',
  'transport',
  'adventure',
  'rest',
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function emptyActivity(): ItineraryActivity {
  return {
    id: uid(),
    name: '',
    time: '09:00',
    location: '',
    notes: '',
    category: 'sightseeing',
    estimated_cost: 0,
  };
}

function getDayCost(day: ItineraryDay): number {
  return day.activities.reduce((s, a) => s + a.estimated_cost, 0);
}

function getTripCost(days: ItineraryDay[]): number {
  return days.reduce((s, d) => s + getDayCost(d), 0);
}

// ── Component ───────────────────────────────────────────────────────────────

export default function ItineraryScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{
    bookingId?: string;
    destinationId?: string;
    startDate?: string;
    endDate?: string;
  }>();

  const bookingId = params.bookingId ?? '';
  const destinationId = params.destinationId ?? '';

  // Build initial days from start/end date or default 3 days
  const buildInitialDays = useCallback((): ItineraryDay[] => {
    const start = params.startDate
      ? new Date(params.startDate)
      : new Date();
    const end = params.endDate
      ? new Date(params.endDate)
      : new Date(start.getTime() + 2 * 86400000);
    const dayCount = Math.max(
      1,
      Math.ceil((end.getTime() - start.getTime()) / 86400000) + 1
    );
    return Array.from({ length: dayCount }, (_, i) => {
      const d = new Date(start.getTime() + i * 86400000);
      return {
        id: uid(),
        date: d.toISOString().slice(0, 10),
        activities: [],
      };
    });
  }, [params.startDate, params.endDate]);

  const [days, setDays] = useState<ItineraryDay[]>(buildInitialDays);
  const [expandedDay, setExpandedDay] = useState<string | null>(
    days.length > 0 ? days[0].id : null
  );
  const [editingActivity, setEditingActivity] = useState<{
    dayId: string;
    activity: ItineraryActivity;
    isNew: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState<string | null>(null);

  // ── Day mutations ──

  const addDay = () => {
    const lastDate =
      days.length > 0
        ? new Date(days[days.length - 1].date)
        : new Date();
    const next = new Date(lastDate.getTime() + 86400000);
    setDays((prev) => [
      ...prev,
      { id: uid(), date: next.toISOString().slice(0, 10), activities: [] },
    ]);
  };

  const removeDay = (dayId: string) => {
    Alert.alert('Remove Day', 'Delete this day and all its activities?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          setDays((prev) => prev.filter((d) => d.id !== dayId)),
      },
    ]);
  };

  // ── Activity mutations ──

  const startAddActivity = (dayId: string) => {
    setEditingActivity({ dayId, activity: emptyActivity(), isNew: true });
  };

  const startEditActivity = (dayId: string, activity: ItineraryActivity) => {
    setEditingActivity({
      dayId,
      activity: { ...activity },
      isNew: false,
    });
  };

  const saveActivity = () => {
    if (!editingActivity) return;
    const { dayId, activity, isNew } = editingActivity;
    if (!activity.name.trim()) {
      Alert.alert('Validation', 'Activity name is required.');
      return;
    }
    setDays((prev) =>
      prev.map((d) => {
        if (d.id !== dayId) return d;
        if (isNew) {
          return { ...d, activities: [...d.activities, activity] };
        }
        return {
          ...d,
          activities: d.activities.map((a) =>
            a.id === activity.id ? activity : a
          ),
        };
      })
    );
    setEditingActivity(null);
  };

  const deleteActivity = (dayId: string, activityId: string) => {
    setDays((prev) =>
      prev.map((d) =>
        d.id === dayId
          ? { ...d, activities: d.activities.filter((a) => a.id !== activityId) }
          : d
      )
    );
  };

  const moveActivity = (
    dayId: string,
    activityId: string,
    direction: 'up' | 'down'
  ) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.id !== dayId) return d;
        const idx = d.activities.findIndex((a) => a.id === activityId);
        if (idx < 0) return d;
        const newIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (newIdx < 0 || newIdx >= d.activities.length) return d;
        const arr = [...d.activities];
        const tmp = arr[idx];
        arr[idx] = arr[newIdx];
        arr[newIdx] = tmp;
        return { ...d, activities: arr };
      })
    );
  };

  // ── Save itinerary ──

  const handleSave = async () => {
    if (!bookingId) {
      Alert.alert('Info', 'No booking linked. Connect a booking to save.');
      return;
    }
    setSaving(true);
    try {
      await ItineraryService.saveItinerary(bookingId, days);
      Alert.alert('Saved', 'Itinerary saved successfully.');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to save';
      Alert.alert('Error', msg);
    } finally {
      setSaving(false);
    }
  };

  // ── Share itinerary ──

  const handleShare = async () => {
    const lines: string[] = ['My Travel Itinerary', ''];
    days.forEach((d) => {
      lines.push(`--- ${formatDate(d.date)} ---`);
      if (d.activities.length === 0) {
        lines.push('  (no activities)');
      }
      d.activities.forEach((a) => {
        lines.push(`  ${a.time} ${a.name} @ ${a.location || 'TBD'}`);
        if (a.notes) lines.push(`    ${a.notes}`);
      });
      lines.push(`  Day budget: KES ${getDayCost(d).toLocaleString()}`);
      lines.push('');
    });
    lines.push(`Total trip cost: KES ${getTripCost(days).toLocaleString()}`);
    try {
      await Share.share({ message: lines.join('\n') });
    } catch {
      // user cancelled
    }
  };

  // ── AI suggestions ──

  const handleSuggest = async (dayId: string, date: string) => {
    if (!destinationId) {
      Alert.alert(
        'Info',
        'Destination not set. Cannot suggest activities without a destination.'
      );
      return;
    }
    setSuggesting(dayId);
    try {
      const suggestions = await ItineraryService.suggestActivities(
        destinationId,
        date
      );
      const newActivities: ItineraryActivity[] = suggestions.map((s) => ({
        id: uid(),
        name: s.name,
        time: s.time,
        location: s.location,
        notes: s.notes,
        category: s.category,
        estimated_cost: s.estimated_cost,
      }));
      setDays((prev) =>
        prev.map((d) =>
          d.id === dayId
            ? { ...d, activities: [...d.activities, ...newActivities] }
            : d
        )
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'AI suggestion failed';
      Alert.alert('Error', msg);
    } finally {
      setSuggesting(null);
    }
  };

  // ── Activity editor modal-like panel ──

  const renderActivityEditor = () => {
    if (!editingActivity) return null;
    const { activity } = editingActivity;

    const updateField = <K extends keyof ItineraryActivity>(
      key: K,
      value: ItineraryActivity[K]
    ) => {
      setEditingActivity((prev) =>
        prev ? { ...prev, activity: { ...prev.activity, [key]: value } } : prev
      );
    };

    return (
      <View style={[styles.editorOverlay, { backgroundColor: theme.background }]}>
        <View style={[styles.editorHeader, { borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => setEditingActivity(null)}>
            <MaterialCommunityIcons name="close" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.editorTitle, { color: theme.text }]}>
            {editingActivity.isNew ? 'Add Activity' : 'Edit Activity'}
          </Text>
          <TouchableOpacity onPress={saveActivity}>
            <Text style={[styles.editorSaveText, { color: theme.primary }]}>Save</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.editorBody} contentContainerStyle={{ paddingBottom: 40 }}>
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Name *</Text>
          <TextInput
            style={[styles.fieldInput, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
            placeholder="Activity name"
            placeholderTextColor={theme.textSecondary}
            value={activity.name}
            onChangeText={(v) => updateField('name', v)}
          />

          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Time</Text>
          <TextInput
            style={[styles.fieldInput, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
            placeholder="e.g. 09:00"
            placeholderTextColor={theme.textSecondary}
            value={activity.time}
            onChangeText={(v) => updateField('time', v)}
          />

          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Location</Text>
          <TextInput
            style={[styles.fieldInput, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
            placeholder="Location"
            placeholderTextColor={theme.textSecondary}
            value={activity.location}
            onChangeText={(v) => updateField('location', v)}
          />

          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Notes</Text>
          <TextInput
            style={[styles.fieldInput, styles.fieldInputMultiline, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
            placeholder="Notes"
            placeholderTextColor={theme.textSecondary}
            value={activity.notes}
            onChangeText={(v) => updateField('notes', v)}
            multiline
          />

          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
            Estimated Cost (KES)
          </Text>
          <TextInput
            style={[styles.fieldInput, { backgroundColor: theme.card, color: theme.text, borderColor: theme.border }]}
            placeholder="0"
            placeholderTextColor={theme.textSecondary}
            value={activity.estimated_cost > 0 ? String(activity.estimated_cost) : ''}
            onChangeText={(v) => updateField('estimated_cost', Number(v) || 0)}
            keyboardType="numeric"
          />

          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Category</Text>
          <View style={styles.categoryRow}>
            {ALL_CATEGORIES.map((cat) => {
              const selected = activity.category === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.categoryChip,
                    { borderColor: theme.border },
                    selected && {
                      backgroundColor: CATEGORY_COLORS[cat],
                      borderColor: CATEGORY_COLORS[cat],
                    },
                  ]}
                  onPress={() => updateField('category', cat)}
                >
                  <MaterialCommunityIcons
                    name={CATEGORY_ICONS[cat]}
                    size={16}
                    color={selected ? '#FFFFFF' : theme.textSecondary}
                  />
                  <Text
                    style={[
                      styles.categoryChipText,
                      { color: selected ? '#FFFFFF' : theme.textSecondary },
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      </View>
    );
  };

  // ── Main render ───────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Itinerary Planner</Text>
        <TouchableOpacity onPress={handleShare} style={styles.backButton}>
          <MaterialCommunityIcons name="share-variant" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      {/* Trip cost summary */}
      <View style={[styles.costSummary, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.costRow}>
          <Text style={[styles.costLabel, { color: theme.textSecondary }]}>
            {days.length} day{days.length !== 1 ? 's' : ''}
          </Text>
          <Text style={[styles.costValue, { color: theme.text }]}>
            Total: KES {getTripCost(days).toLocaleString()}
          </Text>
        </View>
      </View>

      {editingActivity ? (
        renderActivityEditor()
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
          {days.map((day, dayIdx) => {
            const isExpanded = expandedDay === day.id;
            const dayCost = getDayCost(day);

            return (
              <View key={day.id} style={[styles.dayCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                {/* Day header */}
                <TouchableOpacity
                  style={styles.dayHeader}
                  onPress={() => setExpandedDay(isExpanded ? null : day.id)}
                >
                  <View style={styles.dayHeaderLeft}>
                    <View style={[styles.dayBadge, { backgroundColor: theme.primary }]}>
                      <Text style={styles.dayBadgeText}>Day {dayIdx + 1}</Text>
                    </View>
                    <Text style={[styles.dayDate, { color: theme.text }]}>
                      {formatDate(day.date)}
                    </Text>
                  </View>
                  <View style={styles.dayHeaderRight}>
                    <Text style={[styles.dayCost, { color: theme.textSecondary }]}>
                      KES {dayCost.toLocaleString()}
                    </Text>
                    <MaterialCommunityIcons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={24}
                      color={theme.textSecondary}
                    />
                  </View>
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.dayBody}>
                    {day.activities.length === 0 && (
                      <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                        No activities yet. Add one below or let AI suggest!
                      </Text>
                    )}

                    {day.activities.map((act, actIdx) => (
                      <View
                        key={act.id}
                        style={[styles.activityRow, { borderColor: theme.border }]}
                      >
                        <View
                          style={[
                            styles.activityIcon,
                            { backgroundColor: `${CATEGORY_COLORS[act.category]}20` },
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={CATEGORY_ICONS[act.category]}
                            size={18}
                            color={CATEGORY_COLORS[act.category]}
                          />
                        </View>
                        <View style={styles.activityContent}>
                          <Text style={[styles.activityName, { color: theme.text }]}>
                            {act.name}
                          </Text>
                          <Text style={[styles.activityMeta, { color: theme.textSecondary }]}>
                            {act.time}
                            {act.location ? ` \u00B7 ${act.location}` : ''}
                          </Text>
                          {act.notes ? (
                            <Text style={[styles.activityNotes, { color: theme.textSecondary }]}>
                              {act.notes}
                            </Text>
                          ) : null}
                          {act.estimated_cost > 0 && (
                            <Text style={[styles.activityCost, { color: theme.primary }]}>
                              KES {act.estimated_cost.toLocaleString()}
                            </Text>
                          )}
                        </View>
                        <View style={styles.activityActions}>
                          <TouchableOpacity
                            onPress={() => moveActivity(day.id, act.id, 'up')}
                            disabled={actIdx === 0}
                            style={styles.moveBtn}
                          >
                            <MaterialCommunityIcons
                              name="arrow-up"
                              size={18}
                              color={actIdx === 0 ? theme.border : theme.textSecondary}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => moveActivity(day.id, act.id, 'down')}
                            disabled={actIdx === day.activities.length - 1}
                            style={styles.moveBtn}
                          >
                            <MaterialCommunityIcons
                              name="arrow-down"
                              size={18}
                              color={
                                actIdx === day.activities.length - 1
                                  ? theme.border
                                  : theme.textSecondary
                              }
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => startEditActivity(day.id, act)}
                            style={styles.moveBtn}
                          >
                            <MaterialCommunityIcons
                              name="pencil"
                              size={18}
                              color={theme.textSecondary}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => deleteActivity(day.id, act.id)}
                            style={styles.moveBtn}
                          >
                            <MaterialCommunityIcons
                              name="delete-outline"
                              size={18}
                              color={theme.error}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}

                    {/* Action buttons */}
                    <View style={styles.dayActions}>
                      <TouchableOpacity
                        style={[styles.addActivityBtn, { borderColor: theme.primary }]}
                        onPress={() => startAddActivity(day.id)}
                      >
                        <MaterialCommunityIcons name="plus" size={18} color={theme.primary} />
                        <Text style={[styles.addActivityText, { color: theme.primary }]}>
                          Add Activity
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.suggestBtn, { backgroundColor: theme.primary }]}
                        onPress={() => handleSuggest(day.id, day.date)}
                        disabled={suggesting === day.id}
                      >
                        {suggesting === day.id ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <MaterialCommunityIcons
                              name="robot-outline"
                              size={18}
                              color="#FFFFFF"
                            />
                            <Text style={styles.suggestBtnText}>AI Suggest</Text>
                          </>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => removeDay(day.id)}
                        style={styles.removeDayBtn}
                      >
                        <MaterialCommunityIcons
                          name="trash-can-outline"
                          size={18}
                          color={theme.error}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {/* Add day */}
          <TouchableOpacity
            style={[styles.addDayBtn, { borderColor: theme.border }]}
            onPress={addDay}
          >
            <MaterialCommunityIcons name="plus-circle-outline" size={22} color={theme.primary} />
            <Text style={[styles.addDayText, { color: theme.primary }]}>Add Day</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Save button (sticky at bottom) */}
      {!editingActivity && (
        <View style={[styles.bottomBar, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: theme.primary }]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <MaterialCommunityIcons name="content-save" size={20} color="#FFFFFF" />
                <Text style={styles.saveBtnText}>Save Itinerary</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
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

  // Cost summary
  costSummary: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    ...SHADOWS.small,
  },
  costRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  costLabel: { fontSize: 14, fontWeight: '500' },
  costValue: { fontSize: 16, fontWeight: '700' },

  // Day card
  dayCard: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    ...SHADOWS.small,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  dayHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  dayBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  dayDate: { fontSize: 15, fontWeight: '600' },
  dayCost: { fontSize: 13 },
  dayBody: { paddingHorizontal: 14, paddingBottom: 14 },

  emptyText: { fontSize: 13, fontStyle: 'italic', marginBottom: 12 },

  // Activity row
  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  activityIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activityContent: { flex: 1 },
  activityName: { fontSize: 15, fontWeight: '600' },
  activityMeta: { fontSize: 12, marginTop: 2 },
  activityNotes: { fontSize: 12, marginTop: 2, fontStyle: 'italic' },
  activityCost: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  activityActions: { flexDirection: 'column', gap: 2 },
  moveBtn: { padding: 4 },

  // Day actions
  dayActions: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8 },
  addActivityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  addActivityText: { fontSize: 13, fontWeight: '600' },
  suggestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  suggestBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  removeDayBtn: { marginLeft: 'auto', padding: 8 },

  // Add day
  addDayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  addDayText: { fontSize: 15, fontWeight: '600' },

  // Bottom bar
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    borderTopWidth: 1,
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  // Editor overlay
  editorOverlay: { flex: 1 },
  editorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  editorTitle: { fontSize: 18, fontWeight: '700' },
  editorSaveText: { fontSize: 16, fontWeight: '700' },
  editorBody: { paddingHorizontal: 16, paddingTop: 16 },

  // Fields
  fieldLabel: { fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  fieldInput: {
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  fieldInputMultiline: { minHeight: 80, textAlignVertical: 'top' },

  // Category chips
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  categoryChipText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
});
