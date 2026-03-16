import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { LoadingSpinner } from '../../components/LoadingSpinner';

const TRAVEL_PREFERENCES = [
  'Beach',
  'Mountain',
  'City',
  'Adventure',
  'Cultural',
  'Food',
  'Luxury',
  'Budget',
];

const BUDGET_RANGES = [
  { label: 'Budget', value: [0, 1000] as [number, number] },
  { label: 'Mid-Range', value: [1000, 3000] as [number, number] },
  { label: 'Luxury', value: [3000, 10000] as [number, number] },
  { label: 'Ultra Luxury', value: [10000, 100000] as [number, number] },
];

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
  const [selectedPreferences, setSelectedPreferences] = useState<string[]>([]);
  const [selectedBudget, setSelectedBudget] = useState<[number, number] | null>(
    null
  );

  const togglePreference = (pref: string) => {
    if (selectedPreferences.includes(pref)) {
      setSelectedPreferences(
        selectedPreferences.filter((p) => p !== pref)
      );
    } else {
      setSelectedPreferences([...selectedPreferences, pref]);
    }
  };

  const handleStep1 = () => {
    if (!name || !email || !password || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    if (password.length < 8) {
      Alert.alert('Error', 'Password must be at least 8 characters');
      return;
    }

    setStep(2);
  };

  const handleStep2 = () => {
    if (selectedPreferences.length === 0 || !selectedBudget) {
      Alert.alert('Error', 'Please select preferences and budget');
      return;
    }

    handleRegister();
  };

  const handleRegister = async () => {
    try {
      await register({
        name,
        email,
        password,
        preferences: {
          travelTypes: selectedPreferences,
          budgetRange: selectedBudget!,
        },
      });
      router.replace('/(tabs)');
    } catch (error: any) {
      Alert.alert(
        'Registration Failed',
        error.message || 'An error occurred during registration'
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => {
                if (step > 1) setStep(step - 1);
                else router.back();
              }}
              disabled={isLoading}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={24}
                color={COLORS.primary}
              />
            </TouchableOpacity>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.stepIndicator}>
              Step {step} of 2
            </Text>
          </View>

          {/* Step 1: Account Info */}
          {step === 1 && (
            <View style={styles.form}>
              <Text style={styles.sectionTitle}>Account Information</Text>

              {/* Name Input */}
              <View style={styles.inputContainer}>
                <MaterialCommunityIcons
                  name="account"
                  size={20}
                  color={COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Full Name"
                  placeholderTextColor={COLORS.gray400}
                  value={name}
                  onChangeText={setName}
                  editable={!isLoading}
                />
              </View>

              {/* Email Input */}
              <View style={styles.inputContainer}>
                <MaterialCommunityIcons
                  name="email"
                  size={20}
                  color={COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Email Address"
                  placeholderTextColor={COLORS.gray400}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                  editable={!isLoading}
                />
              </View>

              {/* Password Input */}
              <View style={styles.inputContainer}>
                <MaterialCommunityIcons
                  name="lock"
                  size={20}
                  color={COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor={COLORS.gray400}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  editable={!isLoading}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                >
                  <MaterialCommunityIcons
                    name={showPassword ? 'eye-off' : 'eye'}
                    size={20}
                    color={COLORS.gray500}
                  />
                </TouchableOpacity>
              </View>

              {/* Confirm Password Input */}
              <View style={styles.inputContainer}>
                <MaterialCommunityIcons
                  name="lock-check"
                  size={20}
                  color={COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Confirm Password"
                  placeholderTextColor={COLORS.gray400}
                  secureTextEntry={!showConfirmPassword}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  editable={!isLoading}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                  disabled={isLoading}
                >
                  <MaterialCommunityIcons
                    name={showConfirmPassword ? 'eye-off' : 'eye'}
                    size={20}
                    color={COLORS.gray500}
                  />
                </TouchableOpacity>
              </View>

              <LinearGradient
                colors={COLORS.gradientPrimary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.nextButton}
              >
                <TouchableOpacity
                  onPress={handleStep1}
                  disabled={isLoading}
                  style={styles.buttonContent}
                >
                  {isLoading ? (
                    <LoadingSpinner size="small" color={COLORS.white} />
                  ) : (
                    <Text style={styles.buttonText}>Next Step</Text>
                  )}
                </TouchableOpacity>
              </LinearGradient>
            </View>
          )}

          {/* Step 2: Preferences */}
          {step === 2 && (
            <View style={styles.form}>
              <Text style={styles.sectionTitle}>Travel Preferences</Text>

              {/* Preferences Tags */}
              <Text style={styles.label}>What do you love?</Text>
              <View style={styles.tagsContainer}>
                {TRAVEL_PREFERENCES.map((pref) => (
                  <TouchableOpacity
                    key={pref}
                    style={[
                      styles.tag,
                      selectedPreferences.includes(pref) &&
                      styles.tagSelected,
                    ]}
                    onPress={() => togglePreference(pref)}
                    disabled={isLoading}
                  >
                    <Text
                      style={[
                        styles.tagText,
                        selectedPreferences.includes(pref) &&
                        styles.tagTextSelected,
                      ]}
                    >
                      {pref}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Budget Range */}
              <Text style={styles.label}>Budget Range (per trip)</Text>
              <View style={styles.budgetContainer}>
                {BUDGET_RANGES.map((range) => (
                  <TouchableOpacity
                    key={range.label}
                    style={[
                      styles.budgetOption,
                      selectedBudget === range.value &&
                      styles.budgetOptionSelected,
                    ]}
                    onPress={() => setSelectedBudget(range.value)}
                    disabled={isLoading}
                  >
                    <Text
                      style={[
                        styles.budgetLabel,
                        selectedBudget === range.value &&
                        styles.budgetLabelSelected,
                      ]}
                    >
                      {range.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <LinearGradient
                colors={COLORS.gradientPrimary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.nextButton}
              >
                <TouchableOpacity
                  onPress={handleStep2}
                  disabled={isLoading}
                  style={styles.buttonContent}
                >
                  {isLoading ? (
                    <LoadingSpinner size="small" color={COLORS.white} />
                  ) : (
                    <Text style={styles.buttonText}>Create Account</Text>
                  )}
                </TouchableOpacity>
              </LinearGradient>
            </View>
          )}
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
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 30,
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 28,
    fontWeight: '700',
    color: COLORS.gray900,
  },
  stepIndicator: {
    fontSize: 12,
    color: COLORS.gray500,
    fontWeight: '600',
  },
  form: {
    marginVertical: 20,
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
    borderWidth: 1,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
    backgroundColor: COLORS.gray50,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
    color: COLORS.gray900,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  tag: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray50,
  },
  tagSelected: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray700,
  },
  tagTextSelected: {
    color: COLORS.primary,
  },
  budgetContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  budgetOption: {
    flex: 1,
    minWidth: '48%',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.gray200,
    backgroundColor: COLORS.gray50,
    alignItems: 'center',
  },
  budgetOptionSelected: {
    borderColor: COLORS.primary,
    backgroundColor: `${COLORS.primary}10`,
  },
  budgetLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.gray700,
  },
  budgetLabelSelected: {
    color: COLORS.primary,
  },
  nextButton: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 20,
  },
  buttonContent: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
});
