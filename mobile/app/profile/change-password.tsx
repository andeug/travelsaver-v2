import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../constants/colors';
import { AuthService } from '../../services/auth';
import { useTheme } from '../../contexts/ThemeContext';

// ── Types ────────────────────────────────────────────────────────

interface PasswordRequirement {
  label: string;
  met: boolean;
}

type PasswordStrength = 'weak' | 'fair' | 'good' | 'strong';

// ── Component ────────────────────────────────────────────────────

export default function ChangePasswordScreen() {
  const { theme } = useTheme();
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // ── Password requirements ─────────────────────────────────────

  const requirements: PasswordRequirement[] = useMemo(
    () => [
      { label: 'At least 8 characters', met: newPassword.length >= 8 },
      { label: 'One uppercase letter (A-Z)', met: /[A-Z]/.test(newPassword) },
      { label: 'One lowercase letter (a-z)', met: /[a-z]/.test(newPassword) },
      { label: 'One number (0-9)', met: /\d/.test(newPassword) },
      { label: 'One special character (!@#$...)', met: /[^A-Za-z0-9]/.test(newPassword) },
    ],
    [newPassword]
  );

  const metCount = requirements.filter((r) => r.met).length;

  const passwordStrength: PasswordStrength = useMemo(() => {
    if (newPassword.length === 0) return 'weak';
    if (metCount <= 2) return 'weak';
    if (metCount === 3) return 'fair';
    if (metCount === 4) return 'good';
    return 'strong';
  }, [metCount, newPassword.length]);

  const strengthLabel: Record<PasswordStrength, string> = {
    weak: 'Weak',
    fair: 'Fair',
    good: 'Good',
    strong: 'Strong',
  };

  const strengthColor: Record<PasswordStrength, string> = {
    weak: COLORS.error,
    fair: COLORS.warning,
    good: COLORS.info,
    strong: COLORS.success,
  };

  const strengthWidth: Record<PasswordStrength, `${number}%`> = {
    weak: '25%',
    fair: '50%',
    good: '75%',
    strong: '100%',
  };

  // ── Validation ────────────────────────────────────────────────

  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const allRequirementsMet = metCount === requirements.length;
  const canSubmit =
    currentPassword.length > 0 &&
    newPassword.length > 0 &&
    confirmPassword.length > 0 &&
    allRequirementsMet &&
    passwordsMatch;

  // ── Submit ────────────────────────────────────────────────────

  const handleSubmit = async () => {
    if (!canSubmit) return;

    if (newPassword !== confirmPassword) {
      Alert.alert('Error', 'New passwords do not match.');
      return;
    }

    if (currentPassword === newPassword) {
      Alert.alert('Error', 'New password must be different from your current password.');
      return;
    }

    setSubmitting(true);
    try {
      const success = await AuthService.changePassword(currentPassword, newPassword);
      if (success) {
        Alert.alert('Password Changed', 'Your password has been updated successfully.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      } else {
        Alert.alert('Error', 'Failed to change password. Please check your current password.');
      }
    } catch (err: any) {
      const message =
        err?.message?.toLowerCase().includes('current password') ||
        err?.message?.toLowerCase().includes('incorrect')
          ? 'Your current password is incorrect.'
          : err?.message || 'An unexpected error occurred. Please try again.';
      Alert.alert('Error', message);
    } finally {
      setSubmitting(false);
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
        {/* Header icon */}
        <View style={styles.iconSection}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons name="lock-reset" size={32} color={COLORS.primary} />
          </View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Change Password</Text>
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>
            Enter your current password and choose a new one
          </Text>
        </View>

        {/* Password Requirements (always visible) */}
        <View style={[styles.requirementsSection, { backgroundColor: theme.background, marginTop: 16 }]}>
          <Text style={styles.requirementsTitle}>Password Requirements</Text>
          {requirements.map((req) => (
            <View key={req.label} style={styles.requirementRow}>
              <MaterialCommunityIcons
                name={req.met ? 'check-circle' : 'circle-outline'}
                size={18}
                color={req.met ? COLORS.success : COLORS.gray400}
              />
              <Text
                style={[
                  styles.requirementText,
                  req.met && styles.requirementTextMet,
                ]}
              >
                {req.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Current Password */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Current Password</Text>
        <View style={[styles.passwordContainer, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <TextInput
            style={styles.passwordInput}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="Enter current password"
            placeholderTextColor={COLORS.gray400}
            secureTextEntry={!showCurrent}
            autoCapitalize="none"
            autoComplete="password"
          />
          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setShowCurrent(!showCurrent)}
          >
            <MaterialCommunityIcons
              name={showCurrent ? 'eye-off' : 'eye'}
              size={20}
              color={COLORS.gray500}
            />
          </TouchableOpacity>
        </View>

        {/* New Password */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>New Password</Text>
        <View style={[styles.passwordContainer, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <TextInput
            style={styles.passwordInput}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="Enter new password"
            placeholderTextColor={COLORS.gray400}
            secureTextEntry={!showNew}
            autoCapitalize="none"
            autoComplete="new-password"
          />
          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setShowNew(!showNew)}
          >
            <MaterialCommunityIcons
              name={showNew ? 'eye-off' : 'eye'}
              size={20}
              color={COLORS.gray500}
            />
          </TouchableOpacity>
        </View>

        {/* Password Strength Indicator */}
        {newPassword.length > 0 && (
          <View style={styles.strengthSection}>
            <View style={styles.strengthBarBg}>
              <View
                style={[
                  styles.strengthBarFill,
                  {
                    width: strengthWidth[passwordStrength],
                    backgroundColor: strengthColor[passwordStrength],
                  },
                ]}
              />
            </View>
            <Text style={[styles.strengthLabel, { color: strengthColor[passwordStrength] }]}>
              {strengthLabel[passwordStrength]}
            </Text>
          </View>
        )}

        {/* Password Requirements (inline, shown only when typing) */}
        {/* Requirements are always visible at the top of the form */}

        {/* Confirm New Password */}
        <Text style={[styles.label, { color: theme.textSecondary }]}>Confirm New Password</Text>
        <View style={[styles.passwordContainer, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <TextInput
            style={[
              styles.passwordInput,
              confirmPassword.length > 0 && !passwordsMatch && styles.inputError,
            ]}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Re-enter new password"
            placeholderTextColor={COLORS.gray400}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
            autoComplete="new-password"
          />
          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setShowConfirm(!showConfirm)}
          >
            <MaterialCommunityIcons
              name={showConfirm ? 'eye-off' : 'eye'}
              size={20}
              color={COLORS.gray500}
            />
          </TouchableOpacity>
        </View>
        {confirmPassword.length > 0 && !passwordsMatch && (
          <Text style={styles.errorText}>Passwords do not match</Text>
        )}
        {confirmPassword.length > 0 && passwordsMatch && (
          <View style={styles.matchRow}>
            <MaterialCommunityIcons name="check-circle" size={16} color={COLORS.success} />
            <Text style={styles.matchText}>Passwords match</Text>
          </View>
        )}

        {/* Submit Button */}
        <TouchableOpacity
          style={[styles.submitButton, (!canSubmit || submitting) && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit || submitting}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={COLORS.white} />
          ) : (
            <Text style={styles.submitButtonText}>Update Password</Text>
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

  // Header
  iconSection: {
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 12,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  headerSubtitle: {
    fontSize: 14,
    color: COLORS.gray500,
    marginTop: 4,
    textAlign: 'center',
  },

  // Fields
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray700,
    marginBottom: 8,
    marginTop: 20,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    backgroundColor: COLORS.gray50,
    overflow: 'hidden',
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.gray900,
  },
  inputError: {
    borderColor: COLORS.error,
  },
  eyeButton: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },

  // Strength
  strengthSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  strengthBarBg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.gray200,
    overflow: 'hidden',
  },
  strengthBarFill: {
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 50,
  },

  // Requirements
  requirementsSection: {
    marginTop: 16,
    backgroundColor: COLORS.gray50,
    borderRadius: 12,
    padding: 14,
  },
  requirementsTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray700,
    marginBottom: 10,
  },
  requirementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  requirementText: {
    fontSize: 13,
    color: COLORS.gray500,
  },
  requirementTextMet: {
    color: COLORS.success,
  },

  // Match
  errorText: {
    fontSize: 12,
    color: COLORS.error,
    marginTop: 4,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  matchText: {
    fontSize: 12,
    color: COLORS.success,
    fontWeight: '500',
  },

  // Submit
  submitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 32,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
