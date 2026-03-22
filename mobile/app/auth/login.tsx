import React, { useState, useEffect, useRef } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { COLORS } from '../../constants/colors';
import { useAuth } from '../../contexts/AuthContext';
import { AuthService, TwoFactorRequiredError } from '../../services/auth';
import { BiometricService, BiometricStatus } from '../../services/biometric';
import { StorageService } from '../../services/storage';
import { getErrorMessage } from '../../services/api';
import {
  useGoogleAuth,
  extractGoogleToken,
  signInWithApple,
  authenticateWithBackend,
} from '../../services/socialAuth';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_PASSWORD_LENGTH = 8;

export default function LoginScreen() {
  const router = useRouter();
  const { login, verify2FA, isLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus | null>(null);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  // 2FA state
  const [twoFactorMode, setTwoFactorMode] = useState(false);
  const [tempToken, setTempToken] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [verifying2FA, setVerifying2FA] = useState(false);

  // Google Auth hook (must be called at top level)
  const { request: googleRequest, response: googleResponse, promptAsync: googlePromptAsync } = useGoogleAuth();

  // Validation state
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);

  const passwordRef = useRef<TextInput>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    BiometricService.getStatus().then(setBiometricStatus);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  // Handle Google auth response when it arrives
  useEffect(() => {
    if (!googleResponse) return;

    const handleGoogleResponse = async () => {
      setGoogleLoading(true);
      try {
        const result = extractGoogleToken(googleResponse);
        if (!result) {
          // User cancelled or no token — silently ignore cancellation
          if (googleResponse.type === 'cancel' || googleResponse.type === 'dismiss') {
            return;
          }
          Alert.alert('Google Sign-In', 'Could not retrieve authentication token.');
          return;
        }

        await authenticateWithBackend(result);
        router.replace('/(tabs)');
      } catch (error: any) {
        Alert.alert('Google Sign-In Failed', getErrorMessage(error));
      } finally {
        setGoogleLoading(false);
      }
    };

    handleGoogleResponse();
  }, [googleResponse]);

  const emailError = emailTouched && email.length > 0 && !EMAIL_REGEX.test(email)
    ? 'Enter a valid email address'
    : '';
  const passwordError = passwordTouched && password.length > 0 && password.length < MIN_PASSWORD_LENGTH
    ? `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
    : '';

  const isFormValid = EMAIL_REGEX.test(email) && password.length >= MIN_PASSWORD_LENGTH;

  const handleBiometricLogin = async () => {
    setBiometricLoading(true);
    try {
      const token = await BiometricService.loginWithBiometric();
      if (token) {
        // Store the auth token so the AuthContext bootstrapAsync can find it
        await StorageService.setSecure('auth_token', token);

        // Ensure user_data is present so AuthContext.bootstrapAsync recognises
        // the session on re-mount. The biometric token is the same access_token
        // that was stored when biometric login was first enabled, and user_data
        // should already be persisted from the original login. If for some reason
        // it's missing, create a minimal placeholder — bootstrapAsync will
        // validate via /auth/me in the background anyway.
        const existingUserData = await StorageService.getSecure('user_data');
        if (!existingUserData) {
          const placeholder = JSON.stringify({
            id: '',
            email: '',
            name: '',
            tier: 'bronze',
            totalSavings: 0,
            tripsCount: 0,
            points: 0,
          });
          await StorageService.setSecure('user_data', placeholder);
        }

        // Navigate with replace so the AuthProvider re-mounts the tabs layout.
        // The AuthContext bootstrapAsync will detect the stored auth_token and
        // user_data, set isSignedIn=true, and validate the token in background.
        router.replace('/(tabs)');
      } else {
        Alert.alert('Biometric Login', 'Authentication failed or was cancelled.');
      }
    } catch (error: any) {
      const message = getErrorMessage(error);
      const isStaleToken =
        message.toLowerCase().includes('session expired') ||
        message.toLowerCase().includes('token') ||
        message.toLowerCase().includes('unauthorized');

      if (isStaleToken) {
        Alert.alert(
          'Session Expired',
          'Your saved session has expired. Please sign in with your email and password.',
        );
      } else {
        Alert.alert('Biometric Login Failed', message);
      }
    } finally {
      setBiometricLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!isFormValid) {
      if (!EMAIL_REGEX.test(email)) {
        Alert.alert('Invalid Email', 'Please enter a valid email address.');
      } else if (password.length < MIN_PASSWORD_LENGTH) {
        Alert.alert('Invalid Password', `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      }
      return;
    }

    try {
      await login({ email: email.trim().toLowerCase(), password, rememberMe });
      router.replace('/(tabs)');
    } catch (error: any) {
      if (error instanceof TwoFactorRequiredError) {
        setTempToken(error.tempToken);
        setTwoFactorMode(true);
      } else {
        Alert.alert('Login Failed', getErrorMessage(error));
      }
    }
  };

  const handle2FAVerify = async () => {
    if (totpCode.length !== 6) {
      Alert.alert('Invalid Code', 'Please enter a 6-digit verification code.');
      return;
    }
    setVerifying2FA(true);
    try {
      await verify2FA(tempToken, totpCode);
      router.replace('/(tabs)');
    } catch (error: any) {
      Alert.alert('Verification Failed', getErrorMessage(error));
      setTotpCode('');
    } finally {
      setVerifying2FA(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!googleRequest) {
      Alert.alert('Google Sign-In', 'Google authentication is not configured yet.');
      return;
    }
    setGoogleLoading(true);
    try {
      await googlePromptAsync();
      // The response is handled by the useEffect above
    } catch (error: any) {
      Alert.alert('Google Sign-In Failed', getErrorMessage(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    if (Platform.OS !== 'ios') {
      Alert.alert('Apple Sign-In', 'Apple Sign-In is only available on iOS devices.');
      return;
    }
    setAppleLoading(true);
    try {
      const result = await signInWithApple();
      if (!result) {
        // User cancelled — do nothing
        return;
      }

      await authenticateWithBackend(result);
      router.replace('/(tabs)');
    } catch (error: any) {
      // Apple Sign-In cancellation (error code 1001) — ignore silently
      if (error?.code === 'ERR_REQUEST_CANCELED' || error?.code === '1001') {
        return;
      }
      // Show user-friendly message instead of raw error / crash
      const rawMessage = getErrorMessage(error);
      const friendlyMessage =
        rawMessage.includes('network') || rawMessage.includes('NSURLError')
          ? 'A network error occurred. Please check your connection and try again.'
          : rawMessage.includes('credential') || rawMessage.includes('authorization')
          ? 'Apple could not verify your identity. Please try again.'
          : rawMessage || 'Something went wrong with Apple Sign-In. Please try again.';
      Alert.alert('Apple Sign-In Failed', friendlyMessage);
    } finally {
      setAppleLoading(false);
    }
  };

  const handleForgotPassword = () => {
    if (email && EMAIL_REGEX.test(email)) {
      Alert.alert(
        'Reset Password',
        `We will send a reset link to ${email}. Continue?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Send Link',
            onPress: async () => {
              try {
                await AuthService.requestPasswordReset(email.trim().toLowerCase());
                Alert.alert('Email Sent', 'If that email is registered, you will receive a password reset link shortly.');
              } catch (error: any) {
                Alert.alert('Reset Failed', getErrorMessage(error));
              }
            },
          },
        ]
      );
    } else {
      Alert.alert('Forgot Password', 'Please enter your email address first, then tap "Forgot Password?".');
    }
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
          bounces={false}
        >
          <Animated.View style={{ opacity: fadeAnim }}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.logo}>TravelSaver</Text>
              <Text style={styles.tagline}>Explore the World, Save Money</Text>
            </View>

            {/* Form */}
            <View style={styles.form}>
              {twoFactorMode ? (
                /* 2FA Verification */
                <View>
                  <View style={{ alignItems: 'center', marginBottom: 24 }}>
                    <View style={{
                      width: 64, height: 64, borderRadius: 32,
                      backgroundColor: `${COLORS.primary}20`,
                      alignItems: 'center', justifyContent: 'center', marginBottom: 16,
                    }}>
                      <MaterialCommunityIcons name="shield-lock" size={32} color={COLORS.primary} />
                    </View>
                    <Text style={{ fontSize: 24, fontWeight: '700', color: COLORS.gray900, textAlign: 'center' }}>Two-Factor Authentication</Text>
                    <Text style={{ color: COLORS.gray500, textAlign: 'center', marginTop: 8, fontSize: 14 }}>
                      Enter the 6-digit code from your authenticator app
                    </Text>
                  </View>

                  <TextInput
                    style={[styles.input, {
                      textAlign: 'center', fontSize: 24, letterSpacing: 8,
                      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                    }]}
                    value={totpCode}
                    onChangeText={(text) => setTotpCode(text.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    placeholderTextColor={COLORS.gray500}
                    keyboardType="number-pad"
                    maxLength={6}
                    autoFocus
                    accessibilityLabel="Two-factor authentication code"
                    accessibilityHint="Enter the 6-digit code from your authenticator app"
                  />

                  <TouchableOpacity
                    style={[styles.loginButton, {
                      marginTop: 20,
                      opacity: totpCode.length !== 6 || verifying2FA ? 0.5 : 1,
                    }]}
                    onPress={handle2FAVerify}
                    disabled={totpCode.length !== 6 || verifying2FA}
                  >
                    {verifying2FA ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={styles.loginButtonText}>Verify Code</Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={{ alignItems: 'center', marginTop: 16 }}
                    onPress={() => {
                      setTwoFactorMode(false);
                      setTotpCode('');
                      setTempToken('');
                    }}
                  >
                    <Text style={{ color: COLORS.primary, fontSize: 14, fontWeight: '600' }}>
                      Back to sign in
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
              <View>
              {/* Email Input */}
              <View style={[styles.inputContainer, emailError ? styles.inputError : null]}>
                <MaterialCommunityIcons
                  name="email-outline"
                  size={20}
                  color={emailError ? COLORS.error : COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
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
                {email.length > 0 && emailTouched && !emailError && (
                  <MaterialCommunityIcons name="check-circle" size={18} color={COLORS.success} />
                )}
              </View>
              {emailError ? (
                <Text style={styles.errorText}>{emailError}</Text>
              ) : null}

              {/* Password Input */}
              <View style={[styles.inputContainer, passwordError ? styles.inputError : null]}>
                <MaterialCommunityIcons
                  name="lock-outline"
                  size={20}
                  color={passwordError ? COLORS.error : COLORS.primary}
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={passwordRef}
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor={COLORS.gray400}
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                  value={password}
                  onChangeText={setPassword}
                  onBlur={() => setPasswordTouched(true)}
                  editable={!isLoading}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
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
              {passwordError ? (
                <Text style={styles.errorText}>{passwordError}</Text>
              ) : null}

              {/* Remember Me & Forgot Password */}
              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberMe}
                  onPress={() => setRememberMe(!rememberMe)}
                  disabled={isLoading}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.checkbox,
                      rememberMe && styles.checkboxChecked,
                    ]}
                  >
                    {rememberMe && (
                      <MaterialCommunityIcons
                        name="check"
                        size={14}
                        color={COLORS.white}
                      />
                    )}
                  </View>
                  <Text style={styles.rememberMeText}>Remember Me</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleForgotPassword}
                  disabled={isLoading}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.forgotPassword}>Forgot Password?</Text>
                </TouchableOpacity>
              </View>

              {/* Login Button */}
              <TouchableOpacity
                onPress={handleLogin}
                disabled={isLoading || !isFormValid}
                style={[
                  styles.loginButton,
                  (!isFormValid && !isLoading) && styles.loginButtonDisabled,
                ]}
                activeOpacity={0.8}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.loginButtonText}>Sign In</Text>
                )}
              </TouchableOpacity>

              {/* Biometric Login Button */}
              {biometricStatus?.isAvailable && biometricStatus.isEnrolled && biometricStatus.isEnabled && (
                <TouchableOpacity
                  onPress={handleBiometricLogin}
                  disabled={biometricLoading || isLoading}
                  style={styles.biometricButton}
                  activeOpacity={0.7}
                >
                  {biometricLoading ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <>
                      <MaterialCommunityIcons
                        name={biometricStatus.biometricType === 'facial' ? 'face-recognition' : 'fingerprint'}
                        size={22}
                        color={COLORS.primary}
                      />
                      <Text style={styles.biometricButtonText}>
                        Sign in with {BiometricService.getBiometricLabel(biometricStatus.biometricType)}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              {/* Social Login */}
              <View style={styles.divider}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or continue with</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.socialButtons}>
                <TouchableOpacity
                  style={[styles.socialButton, googleLoading && styles.socialButtonLoading]}
                  disabled={isLoading || googleLoading || appleLoading}
                  onPress={handleGoogleSignIn}
                  activeOpacity={0.7}
                >
                  {googleLoading ? (
                    <ActivityIndicator size="small" color={COLORS.gray700} />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="google" size={24} color={COLORS.gray700} />
                      <Text style={styles.socialButtonText}>Google</Text>
                    </>
                  )}
                </TouchableOpacity>

                {Platform.OS === 'ios' && (
                  <TouchableOpacity
                    style={[styles.socialButton, appleLoading && styles.socialButtonLoading]}
                    disabled={isLoading || googleLoading || appleLoading}
                    onPress={handleAppleSignIn}
                    activeOpacity={0.7}
                  >
                    {appleLoading ? (
                      <ActivityIndicator size="small" color={COLORS.gray700} />
                    ) : (
                      <>
                        <MaterialCommunityIcons name="apple" size={24} color={COLORS.gray700} />
                        <Text style={styles.socialButtonText}>Apple</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}
              </View>
              </View>
              )}
            </View>

            {/* Sign Up Link */}
            <View style={styles.signupContainer}>
              <Text style={styles.signupText}>Don't have an account? </Text>
              <TouchableOpacity
                onPress={() => router.push('/auth/register')}
                disabled={isLoading}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                <Text style={styles.signupLink}>Create Account</Text>
              </TouchableOpacity>
            </View>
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
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 36,
  },
  logo: {
    fontSize: 36,
    fontWeight: '800',
    color: COLORS.primary,
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 16,
    color: COLORS.gray500,
    fontWeight: '500',
  },
  form: {
    marginBottom: 16,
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
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  rememberMe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: COLORS.gray300,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  rememberMeText: {
    fontSize: 14,
    color: COLORS.gray700,
    fontWeight: '500',
  },
  forgotPassword: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '600',
  },
  loginButton: {
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButtonDisabled: {
    backgroundColor: COLORS.gray300,
    shadowOpacity: 0,
    elevation: 0,
  },
  loginButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
  biometricButton: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  biometricButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.primary,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.gray200,
  },
  dividerText: {
    paddingHorizontal: 12,
    color: COLORS.gray500,
    fontSize: 13,
    fontWeight: '500',
  },
  socialButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  socialButton: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: COLORS.gray200,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  socialButtonLoading: {
    opacity: 0.7,
  },
  socialButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray700,
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    paddingBottom: 20,
  },
  signupText: {
    fontSize: 14,
    color: COLORS.gray700,
  },
  signupLink: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '700',
  },
});
