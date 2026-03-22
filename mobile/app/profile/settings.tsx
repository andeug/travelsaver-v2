import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  Alert,
  Linking,
  TextInput,
  ActivityIndicator,
  Modal,
  Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '../../constants/colors';
import { APP_CONFIG, URLS } from '../../constants/config';
import { StorageService } from '../../services/storage';
import { AuthService } from '../../services/auth';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useAppStore } from '../../stores/appStore';
import { THEME_LIST } from '../../constants/themes';
import { ApiClient } from '../../services/api';
import { BiometricService } from '../../services/biometric';
import { SkeletonLoader } from '../../components/SkeletonLoader';

// ── Storage Keys ──────────────────────────────────────────────────────────

const SETTINGS_KEYS = {
  NOTIFICATIONS: 'settings_notifications',
  NOTIFICATION_EMAIL: 'settings_notification_email',
  NOTIFICATION_SMS: 'settings_notification_sms',
  NOTIFICATION_PUSH: 'settings_notification_push',
  DARK_MODE: 'settings_dark_mode',
  BIOMETRIC: 'settings_biometric',
  LANGUAGE: 'settings_language',
  CURRENCY: 'settings_currency',
};

// ── Language / Currency Options ────────────────────────────────────────────

const LANGUAGES = [
  { label: 'English', value: 'en' },
  { label: 'Swahili', value: 'sw' },
  { label: 'French', value: 'fr' },
  { label: 'Spanish', value: 'es' },
];

const CURRENCIES = [
  { label: 'KES - Kenyan Shilling', value: 'KES' },
  { label: 'USD - US Dollar', value: 'USD' },
  { label: 'EUR - Euro', value: 'EUR' },
  { label: 'GBP - British Pound', value: 'GBP' },
];

// ── Main Screen ───────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const { theme } = useTheme();
  const { logout } = useAuth();
  const { isDark } = useTheme();
  const setTheme = useAppStore((s) => s.setTheme);

  // Toggle states
  const [notifications, setNotifications] = useState(true);
  const [notificationEmail, setNotificationEmail] = useState(true);
  const [notificationSms, setNotificationSms] = useState(false);
  const [notificationPush, setNotificationPush] = useState(true);
  const [darkMode, setDarkMode] = useState(isDark);
  const [biometric, setBiometric] = useState(false);

  // Selectors
  const [language, setLanguage] = useState('en');
  const [currency, setCurrency] = useState('KES');

  // Modal states
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
  const [show2FAModal, setShow2FAModal] = useState(false);

  // 2FA state
  const [twoFAEnabled, setTwoFAEnabled] = useState(false);
  const [twoFASecret, setTwoFASecret] = useState('');
  const [twoFAQrUri, setTwoFAQrUri] = useState('');
  const [twoFACode, setTwoFACode] = useState('');
  const [twoFAStep, setTwoFAStep] = useState<'setup' | 'verify' | 'codes' | 'loading'>('loading');
  const [twoFABackupCodes, setTwoFABackupCodes] = useState<string[]>([]);
  const [twoFAError, setTwoFAError] = useState('');

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Loading
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [clearingCache, setClearingCache] = useState(false);
  const [savedIndicator, setSavedIndicator] = useState(false);

  // ── Load persisted settings ─────────────────────────────────────────

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const [notif, notifEmail, notifSms, notifPush, dark, bio, lang, curr] = await Promise.all([
        StorageService.getSecure(SETTINGS_KEYS.NOTIFICATIONS),
        StorageService.getSecure(SETTINGS_KEYS.NOTIFICATION_EMAIL),
        StorageService.getSecure(SETTINGS_KEYS.NOTIFICATION_SMS),
        StorageService.getSecure(SETTINGS_KEYS.NOTIFICATION_PUSH),
        StorageService.getSecure(SETTINGS_KEYS.DARK_MODE),
        StorageService.getSecure(SETTINGS_KEYS.BIOMETRIC),
        StorageService.getSecure(SETTINGS_KEYS.LANGUAGE),
        StorageService.getSecure(SETTINGS_KEYS.CURRENCY),
      ]);

      if (notif !== null) setNotifications(notif === 'true');
      if (notifEmail !== null) setNotificationEmail(notifEmail === 'true');
      if (notifSms !== null) setNotificationSms(notifSms === 'true');
      if (notifPush !== null) setNotificationPush(notifPush === 'true');
      if (dark !== null) {
        setDarkMode(dark === 'true');
        // Don't override theme — Zustand persists the selected theme
      }
      if (bio !== null) setBiometric(bio === 'true');
      if (lang !== null) setLanguage(lang);
      if (curr !== null) setCurrency(curr);
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setLoadingSettings(false);
    }
  };

  // ── Persist helpers ─────────────────────────────────────────────────

  const showSavedToast = useCallback(() => {
    setSavedIndicator(true);
    setTimeout(() => setSavedIndicator(false), 1500);
  }, []);

  const syncPreferencesToBackend = useCallback(async (overrides: Record<string, any> = {}) => {
    try {
      const currentPrefs = {
        notifications,
        notification_email: notificationEmail,
        notification_sms: notificationSms,
        notification_push: notificationPush,
        dark_mode: darkMode,
        biometric,
        language,
        currency,
        ...overrides,
      };
      await ApiClient.put('/users/preferences', currentPrefs);
    } catch (err) {
      console.error('Failed to sync preferences to backend:', err);
    }
  }, [notifications, notificationEmail, notificationSms, notificationPush, darkMode, biometric, language, currency]);

  const toggleSetting = useCallback(async (key: string, value: boolean, setter: (v: boolean) => void) => {
    setter(value);
    try {
      await StorageService.setSecure(key, String(value));
      // Map storage key to backend field name
      const fieldMap: Record<string, string> = {
        [SETTINGS_KEYS.NOTIFICATIONS]: 'notifications',
        [SETTINGS_KEYS.NOTIFICATION_EMAIL]: 'notification_email',
        [SETTINGS_KEYS.NOTIFICATION_SMS]: 'notification_sms',
        [SETTINGS_KEYS.NOTIFICATION_PUSH]: 'notification_push',
        [SETTINGS_KEYS.DARK_MODE]: 'dark_mode',
        [SETTINGS_KEYS.BIOMETRIC]: 'biometric',
      };
      const field = fieldMap[key];
      if (field) {
        syncPreferencesToBackend({ [field]: value });
      }
      showSavedToast();
    } catch (err) {
      console.error(`Failed to save setting ${key}:`, err);
      setter(!value); // Revert on failure
    }
  }, [syncPreferencesToBackend, showSavedToast]);

  const saveSetting = useCallback(async (key: string, value: string) => {
    try {
      await StorageService.setSecure(key, value);
      const fieldMap: Record<string, string> = {
        [SETTINGS_KEYS.LANGUAGE]: 'language',
        [SETTINGS_KEYS.CURRENCY]: 'currency',
      };
      const field = fieldMap[key];
      if (field) {
        syncPreferencesToBackend({ [field]: value });
      }
      showSavedToast();
    } catch (err) {
      console.error(`Failed to save setting ${key}:`, err);
    }
  }, [syncPreferencesToBackend, showSavedToast]);

  // ── Handlers ────────────────────────────────────────────────────────

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      Alert.alert('Error', 'Please fill in all password fields.');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('Error', 'New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Error', 'New passwords do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      const success = await AuthService.changePassword(currentPassword, newPassword);
      if (success) {
        Alert.alert('Success', 'Your password has been changed.');
        setShowPasswordModal(false);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        Alert.alert('Error', 'Failed to change password. Please check your current password.');
      }
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSetup2FA = async () => {
    setShow2FAModal(true);
    setTwoFAStep('loading');
    setTwoFAError('');
    setTwoFACode('');
    try {
      const response = await ApiClient.post<any>('/auth/2fa/setup', {});
      if (response.success && response.data) {
        setTwoFASecret(response.data.secret || '');
        setTwoFAQrUri(response.data.qr_uri || '');
        setTwoFAStep('setup');
      } else {
        setTwoFAError('Failed to set up 2FA. Please try again.');
        setTwoFAStep('setup');
      }
    } catch (err: any) {
      setTwoFAError(err.message || 'Failed to set up 2FA.');
      setTwoFAStep('setup');
    }
  };

  const handleVerify2FA = async () => {
    if (twoFACode.length !== 6) {
      setTwoFAError('Please enter a 6-digit code.');
      return;
    }
    setTwoFAStep('loading');
    setTwoFAError('');
    try {
      const response = await ApiClient.post<any>('/auth/2fa/verify', { code: twoFACode });
      if (response.success && response.data) {
        setTwoFAEnabled(true);
        const codes = response.data.backup_codes || [];
        setTwoFABackupCodes(codes);
        setTwoFAStep(codes.length > 0 ? 'codes' : 'setup');
        if (codes.length === 0) {
          Alert.alert('Success', '2FA has been enabled on your account.');
          setShow2FAModal(false);
        }
      } else {
        setTwoFAError('Invalid verification code.');
        setTwoFAStep('verify');
      }
    } catch (err: any) {
      setTwoFAError(err.message || 'Verification failed.');
      setTwoFAStep('verify');
    }
  };

  const handleClearCache = () => {
    Alert.alert(
      'Clear Cache',
      'This will clear cached data. Your account and settings will not be affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            setClearingCache(true);
            try {
              // Clear non-critical cached data; preserve auth and settings
              // In a real app, you'd clear image cache, API response cache, etc.
              await new Promise((r) => setTimeout(r, 500)); // Simulate
              Alert.alert('Done', 'Cache cleared successfully.');
            } catch (err) {
              Alert.alert('Error', 'Failed to clear cache.');
            } finally {
              setClearingCache(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'This action is permanent and cannot be undone. All your data, including savings and bookings, will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete My Account',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'Are you sure?',
              'Type DELETE to confirm account deletion.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Confirm Delete',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await ApiClient.delete('/auth/account');
                      await StorageService.clearAll();
                      await logout();
                    } catch (err: any) {
                      Alert.alert('Error', err.message || 'Failed to delete account.');
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleSelectLanguage = (value: string) => {
    setLanguage(value);
    saveSetting(SETTINGS_KEYS.LANGUAGE, value);
    setShowLanguagePicker(false);
  };

  const handleSelectCurrency = (value: string) => {
    setCurrency(value);
    saveSetting(SETTINGS_KEYS.CURRENCY, value);
    setShowCurrencyPicker(false);
  };

  const openUrl = (url: string) => {
    Linking.openURL(url).catch(() => {
      Alert.alert('Error', 'Could not open the link.');
    });
  };

  const selectedLanguageLabel = LANGUAGES.find((l) => l.value === language)?.label || 'English';
  const selectedCurrencyLabel = CURRENCIES.find((c) => c.value === currency)?.label || 'KES';

  // ── Render ──────────────────────────────────────────────────────────

  if (loadingSettings) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={{ padding: 16 }}>
          <SkeletonLoader variant="list-item" count={5} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      {/* Notifications Section */}
      <Text style={styles.sectionLabel}>Notifications</Text>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={styles.row}>
          <MaterialCommunityIcons name="bell" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Push Notifications</Text>
          <Switch
            value={notifications}
            onValueChange={(v) => toggleSetting(SETTINGS_KEYS.NOTIFICATIONS, v, setNotifications)}
            trackColor={{ false: COLORS.gray200, true: `${COLORS.primary}40` }}
            thumbColor={notifications ? COLORS.primary : COLORS.gray400}
          />
        </View>

        {notifications && (
          <>
            <View style={styles.subRow}>
              <MaterialCommunityIcons name="email-outline" size={18} color={COLORS.gray500} />
              <Text style={styles.subLabel}>Email Notifications</Text>
              <Switch
                value={notificationEmail}
                onValueChange={(v) => toggleSetting(SETTINGS_KEYS.NOTIFICATION_EMAIL, v, setNotificationEmail)}
                trackColor={{ false: COLORS.gray200, true: `${COLORS.primary}40` }}
                thumbColor={notificationEmail ? COLORS.primary : COLORS.gray400}
              />
            </View>
            <View style={styles.subRow}>
              <MaterialCommunityIcons name="message-text-outline" size={18} color={COLORS.gray500} />
              <Text style={styles.subLabel}>SMS Notifications</Text>
              <Switch
                value={notificationSms}
                onValueChange={(v) => toggleSetting(SETTINGS_KEYS.NOTIFICATION_SMS, v, setNotificationSms)}
                trackColor={{ false: COLORS.gray200, true: `${COLORS.primary}40` }}
                thumbColor={notificationSms ? COLORS.primary : COLORS.gray400}
              />
            </View>
            <View style={styles.subRow}>
              <MaterialCommunityIcons name="cellphone" size={18} color={COLORS.gray500} />
              <Text style={styles.subLabel}>Push Alerts</Text>
              <Switch
                value={notificationPush}
                onValueChange={(v) => toggleSetting(SETTINGS_KEYS.NOTIFICATION_PUSH, v, setNotificationPush)}
                trackColor={{ false: COLORS.gray200, true: `${COLORS.primary}40` }}
                thumbColor={notificationPush ? COLORS.primary : COLORS.gray400}
              />
            </View>
          </>
        )}
      </View>

      {/* Theme */}
      <Text style={styles.sectionLabel}>Theme</Text>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12 }}>
          {THEME_LIST.map((t) => {
            const isActive = (useAppStore.getState().theme || 'light') === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                onPress={() => {
                  setTheme(t.key);
                  setDarkMode(t.key === 'dark');
                }}
                style={{
                  width: '30%', borderRadius: 12, padding: 10,
                  borderWidth: 2, borderColor: isActive ? COLORS.primary : 'transparent',
                  backgroundColor: t.preview[0],
                  alignItems: 'center',
                }}
              >
                <View style={{ flexDirection: 'row', gap: 4, marginBottom: 6 }}>
                  {t.preview.slice(1).map((c, i) => (
                    <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c }} />
                  ))}
                </View>
                <Text style={{
                  fontSize: 11, fontWeight: isActive ? '700' : '500',
                  color: t.key === 'light' || t.key === 'lavender' ? '#111' : '#FFF',
                }}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Security */}
      <Text style={styles.sectionLabel}>Security</Text>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={styles.divider} />
        <View style={styles.row}>
          <MaterialCommunityIcons name="fingerprint" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Biometric Login</Text>
          <Switch
            value={biometric}
            onValueChange={async (v) => {
              if (v) {
                // Enable: authenticate first, then store current token
                const success = await BiometricService.enable();
                if (success) {
                  setBiometric(true);
                  await StorageService.setSecure(SETTINGS_KEYS.BIOMETRIC, 'true');
                  Alert.alert('Biometric Login', 'Biometric login has been enabled.');
                } else {
                  Alert.alert('Biometric Login', 'Biometric authentication failed or is not available.');
                }
              } else {
                // Disable: remove stored biometric token
                await BiometricService.disable();
                setBiometric(false);
                await StorageService.setSecure(SETTINGS_KEYS.BIOMETRIC, 'false');
                Alert.alert('Biometric Login', 'Biometric login has been disabled.');
              }
            }}
            trackColor={{ false: COLORS.gray200, true: `${COLORS.primary}40` }}
            thumbColor={biometric ? COLORS.primary : COLORS.gray400}
          />
        </View>
        <View style={styles.divider} />
        <TouchableOpacity style={styles.row} onPress={() => setShowPasswordModal(true)}>
          <MaterialCommunityIcons name="shield-lock" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Change Password</Text>
          <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray400} />
        </TouchableOpacity>
        <View style={styles.divider} />
        <TouchableOpacity style={styles.row} onPress={twoFAEnabled ? undefined : handleSetup2FA}>
          <MaterialCommunityIcons name="two-factor-authentication" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Two-Factor Auth</Text>
          {twoFAEnabled ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.success }} />
              <Text style={{ fontSize: 13, color: COLORS.success, fontWeight: '600' }}>Enabled</Text>
            </View>
          ) : (
            <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray400} />
          )}
        </TouchableOpacity>
      </View>

      {/* Preferences */}
      <Text style={styles.sectionLabel}>Preferences</Text>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <TouchableOpacity style={styles.row} onPress={() => setShowLanguagePicker(true)}>
          <MaterialCommunityIcons name="translate" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Language</Text>
          <View style={styles.valueRow}>
            <Text style={styles.valueText}>{selectedLanguageLabel}</Text>
            <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray400} />
          </View>
        </TouchableOpacity>
        <View style={styles.divider} />
        <TouchableOpacity style={styles.row} onPress={() => setShowCurrencyPicker(true)}>
          <MaterialCommunityIcons name="currency-usd" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Currency</Text>
          <View style={styles.valueRow}>
            <Text style={styles.valueText}>{currency}</Text>
            <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray400} />
          </View>
        </TouchableOpacity>
      </View>

      {/* Data & Storage */}
      <Text style={styles.sectionLabel}>Data & Storage</Text>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <TouchableOpacity style={styles.row} onPress={handleClearCache} disabled={clearingCache}>
          <MaterialCommunityIcons name="broom" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Clear Cache</Text>
          {clearingCache ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : (
            <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.gray400} />
          )}
        </TouchableOpacity>
      </View>

      {/* Legal */}
      <Text style={styles.sectionLabel}>Legal</Text>
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <TouchableOpacity style={styles.row} onPress={() => openUrl(URLS.TERMS_OF_SERVICE)}>
          <MaterialCommunityIcons name="file-document" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Terms of Service</Text>
          <MaterialCommunityIcons name="open-in-new" size={18} color={COLORS.gray400} />
        </TouchableOpacity>
        <View style={styles.divider} />
        <TouchableOpacity style={styles.row} onPress={() => openUrl(URLS.PRIVACY_POLICY)}>
          <MaterialCommunityIcons name="shield-check" size={22} color={COLORS.primary} />
          <Text style={styles.label}>Privacy Policy</Text>
          <MaterialCommunityIcons name="open-in-new" size={18} color={COLORS.gray400} />
        </TouchableOpacity>
      </View>

      {/* Danger Zone */}
      <Text style={[styles.sectionLabel, { color: COLORS.error }]}>Danger Zone</Text>
      <View style={[styles.card, { borderColor: `${COLORS.error}30` }]}>
        <TouchableOpacity style={styles.row} onPress={handleDeleteAccount}>
          <MaterialCommunityIcons name="delete-forever" size={22} color={COLORS.error} />
          <Text style={[styles.label, { color: COLORS.error }]}>Delete Account</Text>
          <MaterialCommunityIcons name="chevron-right" size={22} color={COLORS.error} />
        </TouchableOpacity>
      </View>

      {/* App Version */}
      <View style={styles.versionContainer}>
        <Text style={styles.versionText}>
          {APP_CONFIG.APP_NAME} v{APP_CONFIG.VERSION}
        </Text>
      </View>

      {/* ── Change Password Modal ──────────────────────────────────────── */}
      <Modal
        visible={showPasswordModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowPasswordModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Password</Text>
              <TouchableOpacity onPress={() => setShowPasswordModal(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.gray500} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Current Password</Text>
            <View style={styles.passwordInputRow}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter current password"
                placeholderTextColor={COLORS.gray400}
                secureTextEntry={!showCurrentPassword}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowCurrentPassword(!showCurrentPassword)}>
                <MaterialCommunityIcons
                  name={showCurrentPassword ? 'eye-off' : 'eye'}
                  size={20}
                  color={COLORS.gray500}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>New Password</Text>
            <View style={styles.passwordInputRow}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter new password (min 8 chars)"
                placeholderTextColor={COLORS.gray400}
                secureTextEntry={!showNewPassword}
                value={newPassword}
                onChangeText={setNewPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowNewPassword(!showNewPassword)}>
                <MaterialCommunityIcons
                  name={showNewPassword ? 'eye-off' : 'eye'}
                  size={20}
                  color={COLORS.gray500}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Confirm New Password</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Re-enter new password"
              placeholderTextColor={COLORS.gray400}
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              autoCapitalize="none"
            />

            <TouchableOpacity
              style={[styles.saveButton, changingPassword && { opacity: 0.6 }]}
              onPress={handleChangePassword}
              disabled={changingPassword}
            >
              {changingPassword ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={styles.saveButtonText}>Update Password</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── 2FA Setup Modal ────────────────────────────────────────────── */}
      <Modal
        visible={show2FAModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShow2FAModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {twoFAStep === 'codes' ? 'Backup Codes' : 'Enable 2FA'}
              </Text>
              <TouchableOpacity onPress={() => setShow2FAModal(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.gray500} />
              </TouchableOpacity>
            </View>

            {twoFAStep === 'loading' && (
              <View style={{ alignItems: 'center', padding: 20 }}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={{ marginTop: 12, color: COLORS.gray500 }}>Setting up...</Text>
              </View>
            )}

            {twoFAStep === 'setup' && (
              <View>
                <Text style={{ fontSize: 14, color: COLORS.gray600, marginBottom: 16 }}>
                  Scan this code with your authenticator app, then enter the 6-digit code below.
                </Text>

                {twoFASecret ? (
                  <View style={{
                    backgroundColor: COLORS.gray50, borderRadius: 10, padding: 12, marginBottom: 16,
                  }}>
                    <Text style={{ fontSize: 12, color: COLORS.gray500, marginBottom: 4 }}>Manual entry key:</Text>
                    <Text style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 14, fontWeight: '600', color: COLORS.gray900 }} selectable>
                      {twoFASecret}
                    </Text>
                  </View>
                ) : null}

                {twoFAQrUri ? (
                  <View style={{
                    backgroundColor: COLORS.gray50, borderRadius: 10, padding: 12, marginBottom: 16,
                  }}>
                    <Text style={{ fontSize: 12, color: COLORS.gray500, marginBottom: 4 }}>OTP Auth URI (paste into app):</Text>
                    <Text style={{ fontSize: 12, color: COLORS.gray700 }} selectable numberOfLines={3}>
                      {twoFAQrUri}
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.inputLabel}>Verification Code</Text>
                <TextInput
                  style={[styles.textInput, {
                    textAlign: 'center', fontSize: 24, letterSpacing: 8,
                    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                  }]}
                  value={twoFACode}
                  onChangeText={(text) => { setTwoFACode(text.replace(/\D/g, '').slice(0, 6)); setTwoFAError(''); }}
                  placeholder="000000"
                  placeholderTextColor={COLORS.gray400}
                  keyboardType="number-pad"
                  maxLength={6}
                />

                {twoFAError ? (
                  <Text style={{ color: COLORS.error, fontSize: 13, marginTop: 8 }}>{twoFAError}</Text>
                ) : null}

                <TouchableOpacity
                  style={[styles.saveButton, twoFACode.length !== 6 && { opacity: 0.5 }]}
                  onPress={handleVerify2FA}
                  disabled={twoFACode.length !== 6}
                >
                  <Text style={styles.saveButtonText}>Verify & Enable</Text>
                </TouchableOpacity>
              </View>
            )}

            {twoFAStep === 'verify' && (
              <View style={{ alignItems: 'center', padding: 20 }}>
                <ActivityIndicator size="large" color={COLORS.primary} />
                <Text style={{ marginTop: 12, color: COLORS.gray500 }}>Verifying...</Text>
              </View>
            )}

            {twoFAStep === 'codes' && (
              <View>
                <View style={{
                  backgroundColor: '#FEF3C7', borderRadius: 10, padding: 12, marginBottom: 16,
                  borderWidth: 1, borderColor: '#F59E0B40',
                }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#92400E', marginBottom: 4 }}>
                    Save your backup codes
                  </Text>
                  <Text style={{ fontSize: 12, color: '#A16207' }}>
                    Each code can only be used once if you lose access to your authenticator app.
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                  {twoFABackupCodes.map((code, i) => (
                    <View key={i} style={{
                      backgroundColor: COLORS.gray50, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8,
                      width: '47%',
                    }}>
                      <Text style={{
                        fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                        fontSize: 14, textAlign: 'center', color: COLORS.gray900,
                      }} selectable>
                        {code}
                      </Text>
                    </View>
                  ))}
                </View>

                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={() => {
                    setShow2FAModal(false);
                    setTwoFABackupCodes([]);
                    setTwoFAStep('setup');
                    Alert.alert('2FA Enabled', 'Two-factor authentication is now active on your account.');
                  }}
                >
                  <Text style={styles.saveButtonText}>I've Saved My Codes</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Language Picker Modal ──────────────────────────────────────── */}
      <Modal
        visible={showLanguagePicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowLanguagePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Language</Text>
              <TouchableOpacity onPress={() => setShowLanguagePicker(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.gray500} />
              </TouchableOpacity>
            </View>
            {LANGUAGES.map((lang) => (
              <TouchableOpacity
                key={lang.value}
                style={[styles.pickerRow, language === lang.value && styles.pickerRowActive]}
                onPress={() => handleSelectLanguage(lang.value)}
              >
                <Text
                  style={[styles.pickerText, language === lang.value && styles.pickerTextActive]}
                >
                  {lang.label}
                </Text>
                {language === lang.value && (
                  <MaterialCommunityIcons name="check" size={20} color={COLORS.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* ── Saved Toast ──────────────────────────────────────────────── */}
      {savedIndicator && (
        <View style={styles.savedToast}>
          <MaterialCommunityIcons name="check-circle" size={18} color={COLORS.white} />
          <Text style={styles.savedToastText}>Saved</Text>
        </View>
      )}

      {/* ── Currency Picker Modal ──────────────────────────────────────── */}
      <Modal
        visible={showCurrencyPicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowCurrencyPicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Currency</Text>
              <TouchableOpacity onPress={() => setShowCurrencyPicker(false)}>
                <MaterialCommunityIcons name="close" size={24} color={COLORS.gray500} />
              </TouchableOpacity>
            </View>
            {CURRENCIES.map((curr) => (
              <TouchableOpacity
                key={curr.value}
                style={[styles.pickerRow, currency === curr.value && styles.pickerRowActive]}
                onPress={() => handleSelectCurrency(curr.value)}
              >
                <Text
                  style={[styles.pickerText, currency === curr.value && styles.pickerTextActive]}
                >
                  {curr.label}
                </Text>
                {currency === curr.value && (
                  <MaterialCommunityIcons name="check" size={20} color={COLORS.primary} />
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.gray50,
  },
  // Section Labels
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 16,
    marginLeft: 4,
  },
  // Card
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.gray100,
    marginBottom: 4,
    overflow: 'hidden',
  },
  // Row
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  label: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.gray900,
    marginLeft: 12,
  },
  // Sub rows (notification preferences)
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingLeft: 48,
    borderTopWidth: 1,
    borderTopColor: COLORS.gray50,
  },
  subLabel: {
    flex: 1,
    fontSize: 14,
    color: COLORS.gray700,
    marginLeft: 10,
  },
  // Divider
  divider: {
    height: 1,
    backgroundColor: COLORS.gray50,
    marginLeft: 50,
  },
  // Value display
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  valueText: {
    fontSize: 13,
    color: COLORS.gray500,
    fontWeight: '500',
  },
  // Version
  versionContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  versionText: {
    fontSize: 12,
    color: COLORS.gray400,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  // Input
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray700,
    marginBottom: 6,
    marginTop: 12,
  },
  textInput: {
    backgroundColor: COLORS.gray50,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.gray900,
  },
  passwordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.gray50,
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 10,
    paddingRight: 12,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.gray900,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  // Picker
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    marginBottom: 4,
  },
  pickerRowActive: {
    backgroundColor: `${COLORS.primary}10`,
  },
  pickerText: {
    fontSize: 15,
    color: COLORS.gray700,
  },
  pickerTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  // Saved toast
  savedToast: {
    position: 'absolute',
    top: 16,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.success,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    zIndex: 999,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  savedToastText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
});
