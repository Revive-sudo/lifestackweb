import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ensureInboxProject } from '@/lib/cloud-tasks';
import { supabase } from '@/lib/supabase';

const featureCards = [
  { title: 'Organize', symbol: 'OK' },
  { title: 'Focus', symbol: '[]' },
  { title: 'Plan Ahead', symbol: '##' },
];

export default function FrontPageScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const signIn = async () => {
    if (!email.trim() || !password) {
      setAuthMessage('Enter your email and password to continue.');
      return;
    }

    setAuthMessage(null);
    setIsSigningIn(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setIsSigningIn(false);
      setAuthMessage(error.message);
      return;
    }

    if (!data.user?.id) {
      setIsSigningIn(false);
      setAuthMessage('Signed in, but no user profile was returned.');
      return;
    }

    try {
      await ensureInboxProject(data.user.id);
      setAuthMessage('Signed in successfully.');
      router.replace('/today');
    } catch (projectError) {
      setAuthMessage(projectError instanceof Error ? projectError.message : 'Could not prepare Inbox.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const signUp = async () => {
    if (!email.trim() || !password) {
      setAuthMessage('Enter your email and password to create an account.');
      return;
    }

    if (password.length < 6) {
      setAuthMessage('Password must be at least 6 characters.');
      return;
    }

    setAuthMessage(null);
    setIsSigningIn(true);

    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });

    setIsSigningIn(false);

    if (error) {
      setAuthMessage(error.message);
      return;
    }

    setAuthMessage('Check your email for a confirmation link to complete registration.');
  };

  const resetPassword = async () => {
    if (!email.trim()) {
      setAuthMessage('Enter your email to reset your password.');
      return;
    }

    setAuthMessage(null);
    setIsSigningIn(true);

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());

    setIsSigningIn(false);

    if (error) {
      setAuthMessage(error.message);
      return;
    }

    setAuthMessage('Password reset email sent.');
  };

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          style={styles.scrollView}>
          <View style={styles.hero}>
            <Image
              source={require('@/assets/images/lifestack-splash-mark.png')}
              style={styles.logo}
              contentFit="contain"
            />
            <ThemedText type="title" style={styles.brandTitle}>
              LIFESTACK
            </ThemedText>
            <View style={[styles.divider, { backgroundColor: theme.accent }]} />
            <ThemedText type="section" themeColor="textSecondary" style={styles.tagline}>
              Focus on what matters.{'\n'}One task at a time.
            </ThemedText>
          </View>

          <View style={styles.landscape} pointerEvents="none">
            <View style={[styles.sun, { backgroundColor: theme.backgroundElement }]} />
            <View style={[styles.hillBack, { backgroundColor: theme.backgroundSelected }]} />
            <View style={[styles.hillMid, { backgroundColor: theme.accentSoft }]} />
            <View style={[styles.hillFront, { backgroundColor: theme.backgroundSelected }]} />
            <View style={[styles.path, { backgroundColor: theme.backgroundElement }]} />
            <View style={styles.treeGroup}>
              <View style={[styles.treeTall, { backgroundColor: theme.accent }]} />
              <View style={[styles.treeShort, { backgroundColor: theme.accent }]} />
            </View>
          </View>

          <View style={styles.features}>
            {featureCards.map((feature) => (
              <View key={feature.title} style={styles.feature}>
                <ThemedView type="accentSoft" style={styles.featureIcon}>
                  <ThemedText type="subtitle" themeColor="accent" style={styles.featureSymbol}>
                    {feature.symbol}
                  </ThemedText>
                </ThemedView>
                <ThemedText style={styles.featureTitle}>{feature.title}</ThemedText>
              </View>
            ))}
          </View>

          <ThemedView type="backgroundElement" style={styles.signInCard}>
            <View style={styles.signInHeader}>
              <ThemedText type="section">
                {isResettingPassword ? 'Reset password' : isRegistering ? 'Create account' : 'Welcome back'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {isResettingPassword
                  ? 'Enter your email and we will send a recovery link.'
                  : 'Sign in to keep your stack ready across devices.'}
              </ThemedText>
            </View>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              placeholderTextColor={theme.textSecondary}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
              ]}
            />
            {!isResettingPassword && (
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={theme.textSecondary}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.input,
                  { color: theme.text, borderColor: theme.border, backgroundColor: theme.background },
                ]}
              />
            )}
            {authMessage && (
              <ThemedText type="smallBold" themeColor={authMessage.includes('sent') || authMessage.includes('Signed in') ? 'accent' : 'danger'}>
                {authMessage}
              </ThemedText>
            )}
            <Pressable
              disabled={isSigningIn}
              onPress={() => void (isResettingPassword ? resetPassword() : isRegistering ? signUp() : signIn())}
              style={({ pressed }) => [
                styles.signInButton,
                isSigningIn && styles.disabledButton,
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" style={styles.ctaText}>
                {isSigningIn
                  ? isResettingPassword
                    ? 'Sending...'
                    : isRegistering
                    ? 'Creating account...'
                    : 'Signing in...'
                  : isResettingPassword
                    ? 'Send Reset Link'
                    : isRegistering
                    ? 'Create Account'
                    : 'Sign in'}
              </ThemedText>
            </Pressable>
            <View style={styles.authLinks}>
              {!isResettingPassword && (
                <Pressable
                  onPress={() => {
                    setIsRegistering((prev) => !prev);
                    setAuthMessage(null);
                  }}
                  style={({ pressed }) => [styles.toggleMode, pressed && styles.pressed]}>
                  <ThemedText type="small" themeColor="accent">
                    {isRegistering
                      ? 'Already have an account? Sign in'
                      : "Don't have an account? Register"}
                  </ThemedText>
                </Pressable>
              )}
              <Pressable
                onPress={() => {
                  setIsResettingPassword((prev) => !prev);
                  setIsRegistering(false);
                  setAuthMessage(null);
                }}
                style={({ pressed }) => [styles.toggleMode, pressed && styles.pressed]}>
                <ThemedText type="small" themeColor="accent">
                  {isResettingPassword ? 'Back to sign in' : 'Forgot password?'}
                </ThemedText>
              </Pressable>
            </View>
          </ThemedView>

          <View style={styles.footer}>
            <ThemedText type="section" themeColor="accent" style={styles.footerLine}>
              Simple. Clear. In Control.
            </ThemedText>
            <Pressable
              onPress={() => router.push('/today')}
              style={({ pressed }) => [styles.ctaButton, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={styles.ctaText}>
                Open Today
              </ThemedText>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    maxWidth: MaxContentWidth,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    minHeight: '100%',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.five,
    paddingBottom: BottomTabInset + Spacing.four,
    justifyContent: 'space-between',
    gap: Spacing.five,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.four,
  },
  logo: {
    width: 168,
    height: 168,
  },
  brandTitle: {
    fontSize: 48,
    lineHeight: 54,
    textAlign: 'center',
    letterSpacing: 6,
  },
  divider: {
    width: 48,
    height: 3,
    borderRadius: 2,
    marginTop: Spacing.two,
  },
  tagline: {
    textAlign: 'center',
    lineHeight: 30,
    marginTop: Spacing.two,
  },
  landscape: {
    height: 250,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  sun: {
    position: 'absolute',
    width: 94,
    height: 94,
    borderRadius: 47,
    left: '43%',
    top: 32,
    opacity: 0.8,
  },
  hillBack: {
    position: 'absolute',
    left: -80,
    right: -80,
    bottom: 88,
    height: 92,
    borderTopLeftRadius: 240,
    borderTopRightRadius: 220,
    opacity: 0.75,
    transform: [{ rotate: '-7deg' }],
  },
  hillMid: {
    position: 'absolute',
    left: -60,
    right: -40,
    bottom: 64,
    height: 88,
    borderTopLeftRadius: 220,
    borderTopRightRadius: 180,
    opacity: 0.95,
    transform: [{ rotate: '4deg' }],
  },
  hillFront: {
    position: 'absolute',
    left: -20,
    right: -30,
    bottom: 50,
    height: 72,
    borderTopLeftRadius: 160,
    borderTopRightRadius: 180,
    opacity: 0.9,
  },
  path: {
    position: 'absolute',
    width: 220,
    height: 250,
    bottom: -110,
    left: '38%',
    borderTopLeftRadius: 140,
    borderTopRightRadius: 160,
    transform: [{ rotate: '16deg' }],
    opacity: 0.85,
  },
  treeGroup: {
    position: 'absolute',
    right: '25%',
    bottom: 70,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  treeTall: {
    width: 20,
    height: 100,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    transform: [{ rotate: '-3deg' }],
  },
  treeShort: {
    width: 18,
    height: 78,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    opacity: 0.9,
  },
  features: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  feature: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.two,
  },
  featureIcon: {
    width: 76,
    height: 76,
    borderRadius: Radius.large,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureSymbol: {
    lineHeight: 40,
  },
  featureTitle: {
    textAlign: 'center',
  },
  signInCard: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  signInHeader: {
    gap: Spacing.one,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    lineHeight: 22,
  },
  signInButton: {
    alignItems: 'center',
    backgroundColor: '#2F6F5E',
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  toggleMode: {
    alignItems: 'center',
    paddingVertical: Spacing.one,
  },
  authLinks: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  disabledButton: {
    opacity: 0.55,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  footerLine: {
    textAlign: 'center',
  },
  ctaButton: {
    backgroundColor: '#2F6F5E',
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  ctaText: {
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.72,
  },
});
