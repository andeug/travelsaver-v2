import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  BackHandler,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { COLORS } from '../../constants/colors';
import { API_CONFIG } from '../../constants/config';
import { useAuth } from '../../contexts/AuthContext';
import { AuthService } from '../../services/auth';
import { StorageService } from '../../services/storage';
import { useTheme } from '../../contexts/ThemeContext';

// ── Types ────────────────────────────────────────────────────────

interface ProfileFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryCode: string;
  dateOfBirth: Date | null;
  country: string;
  city: string;
  nationality: string;
  passportNumber: string;
  travelPreferences: string[];
  bio: string;
  avatar: string | null;
}

const TRAVEL_PREFERENCES: string[] = [
  'Beach',
  'Mountain',
  'City',
  'Adventure',
  'Cultural',
  'Wildlife',
  'Luxury',
  'Budget',
];

const COUNTRY_CODES: { label: string; value: string }[] = [
  { label: '+1 (US)', value: '+1' },
  { label: '+44 (UK)', value: '+44' },
  { label: '+254 (KE)', value: '+254' },
  { label: '+234 (NG)', value: '+234' },
  { label: '+27 (ZA)', value: '+27' },
  { label: '+91 (IN)', value: '+91' },
  { label: '+86 (CN)', value: '+86' },
  { label: '+81 (JP)', value: '+81' },
  { label: '+49 (DE)', value: '+49' },
  { label: '+33 (FR)', value: '+33' },
  { label: '+61 (AU)', value: '+61' },
  { label: '+55 (BR)', value: '+55' },
  { label: '+971 (AE)', value: '+971' },
];

// ── Component ────────────────────────────────────────────────────

export default function EditProfileScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user, updateUser } = useAuth();

  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showCountryCodePicker, setShowCountryCodePicker] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);

  // Parse the existing name into first/last
  const nameParts = (user?.name || '').split(' ');
  const initialFirstName = nameParts[0] || '';
  const initialLastName = nameParts.slice(1).join(' ') || '';

  const [form, setForm] = useState<ProfileFormData>({
    firstName: initialFirstName,
    lastName: initialLastName,
    email: user?.email || '',
    phone: '',
    countryCode: '+1',
    dateOfBirth: null,
    country: '',
    city: '',
    nationality: '',
    passportNumber: '',
    travelPreferences: user?.preferences?.travelTypes || [],
    bio: '',
    avatar: user?.avatar || null,
  });

  const [originalForm, setOriginalForm] = useState<ProfileFormData>({ ...form });

  // Track changes
  useEffect(() => {
    const changed = JSON.stringify(form) !== JSON.stringify(originalForm);
    setHasChanges(changed);
  }, [form, originalForm]);

  // Prevent back navigation with unsaved changes
  const handleBackPress = useCallback(() => {
    if (hasChanges) {
      Alert.alert(
        'Discard Changes?',
        'You have unsaved changes. Are you sure you want to go back?',
        [
          { text: 'Keep Editing', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: () => router.back() },
        ]
      );
      return true;
    }
    return false;
  }, [hasChanges, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', handleBackPress);
    return () => sub.remove();
  }, [handleBackPress]);

  // ── Form update helper ────────────────────────────────────────

  const updateField = <K extends keyof ProfileFormData>(
    field: K,
    value: ProfileFormData[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  // ── Avatar picker ─────────────────────────────────────────────

  const handleAvatarPick = () => {
    Alert.alert('Change Photo', 'Choose a source', [
      {
        text: 'Camera',
        onPress: () => pickImage('camera'),
      },
      {
        text: 'Gallery',
        onPress: () => pickImage('gallery'),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const pickImage = async (source: 'camera' | 'gallery') => {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Camera access is required to take a photo.');
        return;
      }
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Photo library access is required.');
        return;
      }
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
          })
        : await ImagePicker.launchImageLibraryAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
          });

    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];
    setAvatarUploading(true);

    try {
      const token = await StorageService.getSecure('auth_token');
      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        name: `avatar_${Date.now()}.jpg`,
        type: 'image/jpeg',
      } as any);

      const response = await fetch(`${API_CONFIG.BASE_URL}/users/me/avatar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        const avatarUrl = data.data?.avatar_url || data.avatar_url || asset.uri;
        updateField('avatar', avatarUrl);
      } else {
        // Show local preview but warn user about the failed upload
        updateField('avatar', asset.uri);
        Alert.alert(
          'Upload Failed',
          'Your photo could not be uploaded to the server. It will be shown locally but may not persist. Please try again later.'
        );
      }
    } catch (error) {
      console.error('Avatar upload error:', error);
      // Show local preview but warn user about the failed upload
      updateField('avatar', asset.uri);
      Alert.alert(
        'Upload Failed',
        'Your photo could not be uploaded to the server. It will be shown locally but may not persist. Please try again later.'
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  // ── Date of birth ─────────────────────────────────────────────

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }
    if (selectedDate) {
      updateField('dateOfBirth', selectedDate);
    }
  };

  const formatDob = (date: Date | null): string => {
    if (!date) return '';
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  // ── Travel preferences ────────────────────────────────────────

  const togglePreference = (pref: string) => {
    setForm((prev) => {
      const current = prev.travelPreferences;
      const updated = current.includes(pref)
        ? current.filter((p) => p !== pref)
        : [...current, pref];
      return { ...prev, travelPreferences: updated };
    });
  };

  // ── Passport mask ─────────────────────────────────────────────

  const maskPassport = (value: string): string => {
    if (value.length <= 4) return value;
    return '*'.repeat(value.length - 4) + value.slice(-4);
  };

  // ── Validation ────────────────────────────────────────────────

  const validate = (): string | null => {
    if (!form.firstName.trim()) return 'First name is required.';
    if (!form.lastName.trim()) return 'Last name is required.';
    if (form.phone && !/^[\d\s\-()]+$/.test(form.phone)) {
      return 'Please enter a valid phone number.';
    }
    if (form.bio.length > 500) return 'Bio must be 500 characters or less.';
    return null;
  };

  // ── Save ──────────────────────────────────────────────────────

  const handleSave = async () => {
    const error = validate();
    if (error) {
      Alert.alert('Validation Error', error);
      return;
    }

    setSaving(true);
    try {
      // Map form fields to match backend UserProfileUpdate schema (PUT /users/me)
      const profileData: Record<string, any> = {
        full_name: `${form.firstName.trim()} ${form.lastName.trim()}`,
        phone: form.countryCode + form.phone,
        country: form.country,
        city: form.city,
        nationality: form.nationality,
        passport_number: form.passportNumber,
        date_of_birth: form.dateOfBirth?.toISOString().split('T')[0] || null,
        travel_preferences: form.travelPreferences,
      };

      if (form.avatar) {
        profileData.avatar_url = form.avatar;
      }

      await updateUser(profileData as any);
      setOriginalForm({ ...form });
      setHasChanges(false);

      Alert.alert('Success', 'Your profile has been updated.');
      router.back();
    } catch (err: any) {
      console.error('Save profile error:', err);
      Alert.alert('Error', err.message || 'Failed to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.card }]} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Avatar */}
        <View style={styles.avatarSection}>
          <TouchableOpacity style={styles.avatarWrapper} onPress={handleAvatarPick} disabled={avatarUploading}>
            {form.avatar ? (
              <Image source={{ uri: form.avatar }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <MaterialCommunityIcons name="account" size={48} color={COLORS.gray400} />
              </View>
            )}
            {avatarUploading ? (
              <View style={styles.avatarOverlay}>
                <ActivityIndicator size="small" color={COLORS.white} />
              </View>
            ) : (
              <View style={styles.avatarBadge}>
                <MaterialCommunityIcons name="camera" size={16} color={COLORS.white} />
              </View>
            )}
          </TouchableOpacity>
          <Text style={styles.avatarHint}>Tap to change photo</Text>
        </View>

        {/* First Name */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>First Name *</Text>
        <TextInput
          style={styles.input}
          value={form.firstName}
          onChangeText={(v) => updateField('firstName', v)}
          placeholder="First name"
          placeholderTextColor={COLORS.gray400}
          autoCapitalize="words"
        />

        {/* Last Name */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Last Name *</Text>
        <TextInput
          style={styles.input}
          value={form.lastName}
          onChangeText={(v) => updateField('lastName', v)}
          placeholder="Last name"
          placeholderTextColor={COLORS.gray400}
          autoCapitalize="words"
        />

        {/* Email (read-only) */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Email</Text>
        <View style={styles.readOnlyContainer}>
          <TextInput
            style={[styles.input, styles.readOnlyInput]}
            value={form.email}
            editable={false}
          />
          <MaterialCommunityIcons name="lock" size={16} color={COLORS.gray400} style={styles.lockIcon} />
        </View>
        <Text style={styles.helperText}>Contact support to change your email address</Text>

        {/* Phone Number */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Phone Number</Text>
        <View style={styles.phoneRow}>
          <TouchableOpacity
            style={styles.countryCodeBtn}
            onPress={() => setShowCountryCodePicker(!showCountryCodePicker)}
          >
            <Text style={styles.countryCodeText}>{form.countryCode}</Text>
            <MaterialCommunityIcons name="chevron-down" size={16} color={COLORS.gray600} />
          </TouchableOpacity>
          <TextInput
            style={[styles.input, styles.phoneInput]}
            value={form.phone}
            onChangeText={(v) => updateField('phone', v)}
            placeholder="Phone number"
            placeholderTextColor={COLORS.gray400}
            keyboardType="phone-pad"
          />
        </View>

        {/* Country code picker */}
        {showCountryCodePicker && (
          <View style={[styles.pickerDropdown, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <ScrollView style={styles.pickerScroll} nestedScrollEnabled>
              {COUNTRY_CODES.map((code) => (
                <TouchableOpacity
                  key={code.value}
                  style={[
                    styles.pickerItem,
                    form.countryCode === code.value && styles.pickerItemActive,
                  ]}
                  onPress={() => {
                    updateField('countryCode', code.value);
                    setShowCountryCodePicker(false);
                  }}
                >
                  <Text
                    style={[
                      styles.pickerItemText,
                      form.countryCode === code.value && styles.pickerItemTextActive,
                    ]}
                  >
                    {code.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Date of Birth */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Date of Birth</Text>
        <TouchableOpacity
          style={styles.input}
          onPress={() => setShowDatePicker(true)}
        >
          <Text style={form.dateOfBirth ? styles.inputText : styles.placeholderText}>
            {form.dateOfBirth ? formatDob(form.dateOfBirth) : 'Select date of birth'}
          </Text>
        </TouchableOpacity>
        {showDatePicker && (
          <View style={[styles.datePickerContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <DateTimePicker
              value={form.dateOfBirth || new Date(1990, 0, 1)}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              maximumDate={new Date()}
              minimumDate={new Date(1920, 0, 1)}
              onChange={handleDateChange}
            />
            {Platform.OS === 'ios' && (
              <TouchableOpacity
                style={styles.datePickerDone}
                onPress={() => setShowDatePicker(false)}
              >
                <Text style={styles.datePickerDoneText}>Done</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Country */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Country</Text>
        <TextInput
          style={styles.input}
          value={form.country}
          onChangeText={(v) => updateField('country', v)}
          placeholder="e.g. Kenya"
          placeholderTextColor={COLORS.gray400}
          autoCapitalize="words"
        />

        {/* City */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>City</Text>
        <TextInput
          style={styles.input}
          value={form.city}
          onChangeText={(v) => updateField('city', v)}
          placeholder="e.g. Nairobi"
          placeholderTextColor={COLORS.gray400}
          autoCapitalize="words"
        />

        {/* Nationality */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Nationality</Text>
        <TextInput
          style={styles.input}
          value={form.nationality}
          onChangeText={(v) => updateField('nationality', v)}
          placeholder="e.g. Kenyan"
          placeholderTextColor={COLORS.gray400}
          autoCapitalize="words"
        />

        {/* Passport Number */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Passport Number</Text>
        <TextInput
          style={styles.input}
          value={form.passportNumber}
          onChangeText={(v) => updateField('passportNumber', v.toUpperCase())}
          placeholder="e.g. A12345678"
          placeholderTextColor={COLORS.gray400}
          autoCapitalize="characters"
          secureTextEntry={false}
        />
        {form.passportNumber.length > 0 && (
          <Text style={styles.helperText}>
            Displayed as: {maskPassport(form.passportNumber)}
          </Text>
        )}

        {/* Travel Preferences */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Travel Preferences</Text>
        <Text style={styles.helperText}>Select your travel interests</Text>
        <View style={styles.tagsContainer}>
          {TRAVEL_PREFERENCES.map((pref) => {
            const selected = form.travelPreferences.includes(pref);
            return (
              <TouchableOpacity
                key={pref}
                style={[styles.tag, selected && styles.tagSelected]}
                onPress={() => togglePreference(pref)}
              >
                <Text style={[styles.tagText, selected && styles.tagTextSelected]}>
                  {pref}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Bio / About Me */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>About Me</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={form.bio}
          onChangeText={(v) => updateField('bio', v)}
          placeholder="Tell us about yourself and your travel style..."
          placeholderTextColor={COLORS.gray400}
          multiline
          maxLength={500}
          textAlignVertical="top"
        />
        <Text style={styles.charCount}>{form.bio.length}/500</Text>

        {/* Save Button */}
        <TouchableOpacity
          style={[styles.saveButton, (!hasChanges || saving) && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={!hasChanges || saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={COLORS.white} />
          ) : (
            <Text style={styles.saveButtonText}>Save Changes</Text>
          )}
        </TouchableOpacity>

        {/* Bottom spacer */}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ── Styles ──────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },

  // Avatar
  avatarSection: {
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 8,
  },
  avatarWrapper: {
    position: 'relative',
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: COLORS.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 50,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: COLORS.white,
  },
  avatarHint: {
    fontSize: 13,
    color: COLORS.gray500,
    marginTop: 8,
  },

  // Form fields
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray700,
    marginBottom: 8,
    marginTop: 20,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.gray900,
    backgroundColor: COLORS.gray50,
  },
  inputText: {
    fontSize: 15,
    color: COLORS.gray900,
  },
  placeholderText: {
    fontSize: 15,
    color: COLORS.gray400,
  },
  readOnlyContainer: {
    position: 'relative',
  },
  readOnlyInput: {
    backgroundColor: COLORS.gray100,
    color: COLORS.gray500,
  },
  lockIcon: {
    position: 'absolute',
    right: 14,
    top: 14,
  },
  helperText: {
    fontSize: 12,
    color: COLORS.gray400,
    marginTop: 4,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  charCount: {
    fontSize: 12,
    color: COLORS.gray400,
    textAlign: 'right',
    marginTop: 4,
  },

  // Phone
  phoneRow: {
    flexDirection: 'row',
    gap: 8,
  },
  countryCodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: COLORS.gray50,
    minWidth: 80,
  },
  countryCodeText: {
    fontSize: 15,
    color: COLORS.gray900,
    fontWeight: '500',
  },
  phoneInput: {
    flex: 1,
  },

  // Country code picker
  pickerDropdown: {
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    marginTop: 4,
    overflow: 'hidden',
    maxHeight: 200,
  },
  pickerScroll: {
    maxHeight: 200,
  },
  pickerItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  pickerItemActive: {
    backgroundColor: COLORS.primaryLight + '15',
  },
  pickerItemText: {
    fontSize: 14,
    color: COLORS.gray700,
  },
  pickerItemTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },

  // Date picker
  datePickerContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    marginTop: 8,
    overflow: 'hidden',
  },
  datePickerDone: {
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray200,
  },
  datePickerDoneText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.primary,
  },

  // Tags
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  tag: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray50,
  },
  tagSelected: {
    backgroundColor: COLORS.primary + '15',
    borderColor: COLORS.primary,
  },
  tagText: {
    fontSize: 14,
    color: COLORS.gray600,
    fontWeight: '500',
  },
  tagTextSelected: {
    color: COLORS.primary,
    fontWeight: '600',
  },

  // Save button
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 32,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
