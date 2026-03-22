import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Animated,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const TRAVEL_PREFERENCES = [
  { label: 'Beach', icon: 'beach' },
  { label: 'Mountain', icon: 'image-filter-hdr' },
  { label: 'City', icon: 'city' },
  { label: 'Adventure', icon: 'hiking' },
  { label: 'Cultural', icon: 'bank' },
  { label: 'Food', icon: 'food' },
  { label: 'Luxury', icon: 'diamond-stone' },
  { label: 'Budget', icon: 'cash' },
];

const BUDGET_RANGES = [
  { label: 'Budget', subtitle: 'Under KES 100K', value: [0, 1000] as [number, number] },
  { label: 'Mid-Range', subtitle: 'KES 100K-300K', value: [1000, 3000] as [number, number] },
  { label: 'Luxury', subtitle: 'KES 300K-1M', value: [3000, 10000] as [number, number] },
  { label: 'Ultra Luxury', subtitle: 'KES 1M+', value: [10000, 100000] as [number, number] },
];

type PasswordStrength = 'weak' | 'fair' | 'good' | 'strong';

function getPasswordStrength(pw: string): { level: PasswordStrength; score: number; label: string; color: string } {
  if (pw.length === 0) return { level: 'weak', score: 0, label: '', color: COLORS.gray300 };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;

  if (score <= 1) return { level: 'weak', score: 1, label: 'Weak', color: COLORS.error };
  if (score === 2) return { level: 'fair', score: 2, label: 'Fair', color: COLORS.warning };
  if (score === 3) return { level: 'good', score: 3, label: 'Good', color: COLORS.info };
  return { level: 'strong', score: 4, label: 'Strong', color: COLORS.success };
}

export default function RegisterScreen() {
  const router = useRouter();
  const { register, isLoading } = useAuth();

  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [selectedPreferences, setSelectedPreferences] = useState<string[]>([]);
  const [selectedBudget, setSelectedBudget] = useState<[number, number] | null>(null);

  // Validation touched state
  const [emailTouched, setEmailTouched] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);

  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);
  const stepAnim = useRef(new Animated.Value(1)).current;

  const passwordStrength = getPasswordStrength(password);
  const emailError = emailTouched && email.length > 0 && !EMAIL_REGEX.test(email);
  const confirmMismatch = confirmTouched && confirmPassword.length > 0 && password !== confirmPassword;
  const confirmMatch = confirmTouched && confirmPassword.length > 0 && password === confirmPassword;

  const isStep1Valid =
    name.trim().length >= 2 &&
    EMAIL_REGEX.test(email) &&
    password.length >= 8 &&
    password === confirmPassword &&
    acceptedTerms;

  const togglePreference = (pref: string) => {
    if (selectedPreferences.includes(pref)) {
      setSelectedPreferences(selectedPreferences.filter((p) => p !== pref));
    } else {
      setSelectedPreferences([...selectedPreferences, pref]);
    }
  };

  const animateStep = (nextStep: number) => {
    Animated.sequence([
      Animated.timing(stepAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(stepAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
    ]).start();
    setTimeout(() => setStep(nextStep), 150);
  };

  const handleStep1 = () => {
    if (!name.trim()) {
      Alert.alert('Missing Name', 'Please enter your full name.');
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Weak Password', 'Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password Mismatch', 'Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      Alert.alert('Terms Required', 'Please accept the Terms & Conditions to continue.');
      return;
    }
    animateStep(2);
  };

  const handleStep2 = () => {
    if (selectedPreferences.length === 0) {
      Alert.alert('Preferences', 'Please select at least one travel preference.');
      return;
    }
    if (!selectedBudget) {
      Alert.alert('Budget', 'Please select a budget range.');
      return;
    }
    handleRegister();
  };

  const handleRegister = async () => {
    try {
      await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        preferences: {
          travelTypes: selectedPreferences,
          budgetRange: selectedBudget!,
        },
      });
      router.replace('/(tabs)');
    } catch (error: any) {
      const msg =
        error?.response?.data?.detail ||
        error?.response?.data?.message ||
        error?.message ||
        'An error occurred during registration';
      Alert.alert('Registration Failed', typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
  };

  const renderStepBar = () => (
    <View style={styles.stepBar}>
      <View style={[styles.stepDot, step >= 1 && styles.stepDotActive]} />
      <View style={[styles.stepLine, step >= 2 && styles.stepLineActive]} />
      <View style={[styles.stepDot, step >= 2 && styles.stepDotActive]} />
    </View>
  );

  const renderPasswordStrengthBar = () => {
    if (password.length === 0) return null;
    const segments = [1, 2, 3, 4];
    return (
      <View style={styles.strengthContainer}>
        <View style={styles.strengthBarRow}>
          {segments.map((s) => (
            <View
              key={s}
              style={[
                styles.strengthSegment,
                { backgroundColor: s <= passwordStrength.score ? passwordStrength.color : COLORS.gray200 },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.strengthLabel, { color: passwordStrength.color }]}>
          {passwordStrength.label}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => {
                if (step > 1) animateStep(step - 1);
                else router.back();
              }}
              disabled={isLoading}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color={COLORS.primary}
              />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.title}>Create Account</Text>
              {renderStepBar()}
            </View>
            <Text style={styles.stepIndicator}>
              {step}/2
            </Text>
          </View>

          <Animated.View style={{ opacity: stepAnim }}>
            {/* Step 1: Account Info */}
            {step === 1 && (
              <View style={styles.form}>
                <Text style={styles.sectionTitle}>Account Information</Text>

                {/* Name Input */}
                <View style={styles.inputContainer}>
                  <MaterialCommunityIcons
                    name="account-outline"
                    size={20}
                    color={COLORS.primary}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    placeholderTextColor={COLORS.gray400}
                    autoCapitalize="words"
                    autoComplete="name"
                    value={name}
                    onChangeText={setName}
                    editable={!isLoading}
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                </View>

                {/* Email Input */}
                <View style={[styles.inputContainer, emailError ? styles.inputError : null]}>
                  <MaterialCommunityIcons
                    name="email-outline"
                    size={20}
                    color={emailError ? COLORS.error : COLORS.primary}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    ref={emailRef}
                    style={styles.input}
                    placeholder="Email Address"
                    placeholderTextColor={COLORS.gray400}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    autoCorrect={false}
                    value={email}
                    onChangeText={setEmail}
                    onBlur={() => setEmailTouched(true)}
                    editable={!isLoading}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                  {emailTouched && email.length > 0 && !emailError && (
                    <MaterialCommunityIcons name="check-circle" size={18} color={COLORS.success} />
                  )}
                </View>
                {emailError && (
                  <Text style={styles.errorText}>Enter a valid email address</Text>
                )}

                {/* Password Input */}
                <View style={styles.inputContainer}>
                  <MaterialCommunityIcons
                    name="lock-outline"
                    size={20}
                    color={COLORS.primary}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    placeholder="Password (min. 8 characters)"
                    placeholderTextColor={COLORS.gray400}
                    secureTextEntry={!showPassword}
                    autoComplete="password-new"
                    value={password}
                    onChangeText={setPassword}
                    editable={!isLoading}
                    returnKeyType="next"
                    onSubmitEditing={() => confirmRef.current?.focus()}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    disabled={isLoading}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={styles.eyeButton}
                  >
                    <MaterialCommunityIcons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={22}
                      color={COLORS.gray500}
                    />
                  </TouchableOpacity>
                </View>
                {renderPasswordStrengthBar()}

                {/* Confirm Password Input */}
                <View style={[
                  styles.inputContainer,
                  confirmMismatch ? styles.inputError : null,
                  confirmMatch ? styles.inputSuccess : null,
                ]}>
                  <MaterialCommunityIcons
                    name="lock-check-outline"
                    size={20}
                    color={confirmMismatch ? COLORS.error : confirmMatch ? COLORS.success : COLORS.primary}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    ref={confirmRef}
                    style={styles.input}
                    placeholder="Confirm Password"
                    placeholderTextColor={COLORS.gray400}
                    secureTextEntry={!showConfirmPassword}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    onBlur={() => setConfirmTouched(true)}
                    editable={!isLoading}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                    disabled={isLoading}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    style={styles.eyeButton}
                  >
                    <MaterialCommunityIcons
                      name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={22}
                      color={COLORS.gray500}
                    />
                  </TouchableOpacity>
                  {confirmMatch && (
                    <MaterialCommunityIcons name="check-circle" size={18} color={COLORS.success} style={{ marginLeft: 4 }} />
                  )}
                </View>
                {confirmMismatch && (
                  <Text style={styles.errorText}>Passwords do not match</Text>
                )}

                {/* Terms & Conditions */}
                <View style={styles.termsRow}>
                  <TouchableOpacity
                    onPress={() => setAcceptedTerms(!acceptedTerms)}
                    disabled={isLoading}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}>
                      {acceptedTerms && (
                        <MaterialCommunityIcons name="check" size={14} color={COLORS.white} />
                      )}
                    </View>
                  </TouchableOpacity>
                  <Text style={styles.termsText}>
                    I agree to the{' '}
                    <Text
                      style={styles.termsLink}
                      onPress={() => Linking.openURL('https://travelsaver.app/terms')}
                    >
                      Terms of Service
                    </Text>
                    {' '}and{' '}
                    <Text
                      style={styles.termsLink}
                      onPress={() => Linking.openURL('https://travelsaver.app/privacy')}
                    >
                      Privacy Policy
                    </Text>
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={handleStep1}
                  disabled={isLoading || !isStep1Valid}
                  style={[
                    styles.nextButton,
                    (!isStep1Valid && !isLoading) && styles.buttonDisabled,
                  ]}
                  activeOpacity={0.8}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <View style={styles.buttonRow}>
                      <Text style={styles.buttonText}>Next Step</Text>
                      <MaterialCommunityIcons name="arrow-right" size={20} color={COLORS.white} />
                    </View>
                  )}
                </TouchableOpacity>

                {/* Sign In Link */}
                <View style={styles.signinContainer}>
                  <Text style={styles.signinText}>Already have an account? </Text>
                  <TouchableOpacity
                    onPress={() => router.push('/auth/login')}
                    disabled={isLoading}
                  >
                    <Text style={styles.signinLink}>Sign In</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Step 2: Preferences */}
            {step === 2 && (
              <View style={styles.form}>
                <Text style={styles.sectionTitle}>Travel Preferences</Text>

                {/* Preferences Tags */}
                <Text style={styles.label}>What do you love? (select at least one)</Text>
                <View style={styles.tagsContainer}>
                  {TRAVEL_PREFERENCES.map((pref) => (
                    <TouchableOpacity
                      key={pref.label}
                      style={[
                        styles.tag,
                        selectedPreferences.includes(pref.label) && styles.tagSelected,
                      ]}
                      onPress={() => togglePreference(pref.label)}
                      disabled={isLoading}
                      activeOpacity={0.7}
                    >
                      <MaterialCommunityIcons
                        name={pref.icon as any}
                        size={16}
                        color={selectedPreferences.includes(pref.label) ? COLORS.primary : COLORS.gray500}
                        style={{ marginRight: 6 }}
                      />
                      <Text
                        style={[
                          styles.tagText,
                          selectedPreferences.includes(pref.label) && styles.tagTextSelected,
                        ]}
                      >
                        {pref.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Budget Range */}
                <Text style={styles.label}>Budget Range (per trip)</Text>
                <View style={styles.budgetContainer}>
                  {BUDGET_RANGES.map((range) => {
                    const isSelected = selectedBudget === range.value;
                    return (
                      <TouchableOpacity
                        key={range.label}
                        style={[
                          styles.budgetOption,
                          isSelected && styles.budgetOptionSelected,
                        ]}
                        onPress={() => setSelectedBudget(range.value)}
                        disabled={isLoading}
                        activeOpacity={0.7}
                      >
                        {isSelected && (
                          <MaterialCommunityIcons
                            name="check-circle"
                            size={16}
                            color={COLORS.primary}
                            style={{ marginBottom: 4 }}
                          />
                        )}
                        <Text
                          style={[
                            styles.budgetLabel,
                            isSelected && styles.budgetLabelSelected,
                          ]}
                        >
                          {range.label}
                        </Text>
                        <Text style={[
                          styles.budgetSubtitle,
                          isSelected && { color: COLORS.primary },
                        ]}>
                          {range.subtitle}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  onPress={handleStep2}
                  disabled={isLoading || selectedPreferences.length === 0 || !selectedBudget}
                  style={[
                    styles.nextButton,
                    (selectedPreferences.length === 0 || !selectedBudget) && !isLoading && styles.buttonDisabled,
                  ]}
                  activeOpacity={0.8}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color={COLORS.white} />
                  ) : (
                    <Text style={styles.buttonText}>Create Account</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    gap: 12,
  },
  headerCenter: {
    flex: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.gray900,
    letterSpacing: -0.3,
  },
  stepBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 0,
  },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.gray200,
  },
  stepDotActive: {
    backgroundColor: COLORS.primary,
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: COLORS.gray200,
    maxWidth: 60,
  },
  stepLineActive: {
    backgroundColor: COLORS.primary,
  },
  stepIndicator: {
    fontSize: 14,
    color: COLORS.gray500,
    fontWeight: '700',
  },
  form: {
    marginVertical: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.gray900,
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray700,
    marginBottom: 12,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 4,
    backgroundColor: COLORS.gray50,
    height: 52,
  },
  inputError: {
    borderColor: COLORS.error,
    backgroundColor: '#FEF2F2',
  },
  inputSuccess: {
    borderColor: COLORS.success,
    backgroundColor: '#F0FDF4',
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.gray900,
    paddingVertical: 0,
  },
  eyeButton: {
    padding: 4,
  },
  errorText: {
    fontSize: 12,
    color: COLORS.error,
    fontWeight: '500',
    marginBottom: 8,
    marginLeft: 4,
  },
  strengthContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  strengthBarRow: {
    flexDirection: 'row',
    flex: 1,
    gap: 4,
  },
  strengthSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 44,
    textAlign: 'right',
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 12,
    marginBottom: 24,
    paddingRight: 8,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: COLORS.gray300,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.gray600,
    lineHeight: 20,
  },
  termsLink: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray50,
  },
  tagSelected: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}12`,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray600,
  },
  tagTextSelected: {
    color: COLORS.primary,
  },
  budgetContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  budgetOption: {
    flex: 1,
    minWidth: '46%',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray50,
    alignItems: 'center',
  },
  budgetOptionSelected: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  budgetLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.gray700,
  },
  budgetLabelSelected: {
    color: COLORS.primary,
  },
  budgetSubtitle: {
    fontSize: 11,
    color: COLORS.gray500,
    marginTop: 2,
    fontWeight: '500',
  },
  nextButton: {
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonDisabled: {
    backgroundColor: COLORS.gray300,
    shadowOpacity: 0,
    elevation: 0,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  signinContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  signinText: {
    fontSize: 14,
    color: COLORS.gray600,
  },
  signinLink: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '700',
  },
});
