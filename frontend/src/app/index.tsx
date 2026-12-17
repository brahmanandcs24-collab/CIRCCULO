import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../store/auth';
import { colors } from '../theme';

let splashShown = false; // after the first showing (e.g. post-login/logout redirects) skip the delay

/** Animated splash. Decides where to go next: app, onboarding or login. */
export default function Splash() {
  const router = useRouter();
  const { token, onboarded } = useAuth();
  const scale = useRef(new Animated.Value(0.6)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 6, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => {
      splashShown = true;
      if (token) router.replace('/home');
      else if (!onboarded) router.replace('/onboarding');
      else router.replace('/login');
    }, splashShown ? 0 : 1700);
    return () => clearTimeout(t);
  }, [router, token, onboarded, scale, fade, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['-180deg', '0deg'] });

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.logo, { transform: [{ scale }, { rotate }] }]}>
        <Ionicons name="sync" size={52} color="#fff" />
      </Animated.View>
      <Animated.View style={{ opacity: fade, alignItems: 'center' }}>
        <Text style={styles.brand}>CIRCULO</Text>
        <Text style={styles.tag}>USE MORE. WASTE LESS.</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 104, height: 104, borderRadius: 32, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  brand: { color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: 6 },
  tag: { color: 'rgba(255,255,255,0.85)', fontSize: 12, letterSpacing: 3, marginTop: 8, fontWeight: '600' },
});
