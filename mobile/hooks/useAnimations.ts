/**
 * useAnimations
 *
 * Reusable animation hooks built on React Native's Animated API.
 * No extra dependencies — works out-of-the-box with Expo.
 *
 * Exports:
 *  - useFadeIn(duration?, delay?)       → style with opacity fade-in on mount
 *  - useSlideUp(distance?, duration?)   → slide + fade from below on mount
 *  - useSlideIn(direction?, duration?)  → slide from left/right on mount
 *  - useScale(duration?)                → scale + fade on mount
 *  - usePressScale(activeScale?)        → scale-down on press, spring back
 *  - useStaggered(count, stagger?)      → per-item delays for list animations
 *  - usePulse(duration?)               → continuous pulse for loaders/badges
 *  - useShake()                         → horizontal shake (validation error)
 *  - useSlideInOut(visible, duration?)  → animate visibility toggle (banner)
 */

import { useRef, useEffect } from 'react'
import { Animated, Easing } from 'react-native'

/* ------------------------------------------------------------------ */
/*  useFadeIn                                                          */
/* ------------------------------------------------------------------ */

export function useFadeIn(duration = 400, delay = 0) {
  const opacity = useRef(new Animated.Value(0)).current

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration,
      delay,
      useNativeDriver: true,
      easing: Easing.out(Easing.ease),
    }).start()
  }, [])

  return { style: { opacity } }
}

/* ------------------------------------------------------------------ */
/*  useSlideUp                                                         */
/* ------------------------------------------------------------------ */

export function useSlideUp(distance = 24, duration = 400, delay = 0) {
  const opacity = useRef(new Animated.Value(0)).current
  const translateY = useRef(new Animated.Value(distance)).current

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration,
        delay,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
    ]).start()
  }, [])

  return { style: { opacity, transform: [{ translateY }] } }
}

/* ------------------------------------------------------------------ */
/*  useSlideIn                                                         */
/* ------------------------------------------------------------------ */

export function useSlideIn(direction: 'left' | 'right' = 'right', distance = 40, duration = 380, delay = 0) {
  const opacity = useRef(new Animated.Value(0)).current
  const translateX = useRef(new Animated.Value(direction === 'right' ? distance : -distance)).current

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration,
        delay,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
    ]).start()
  }, [])

  return { style: { opacity, transform: [{ translateX }] } }
}

/* ------------------------------------------------------------------ */
/*  useScale (scale + fade in)                                         */
/* ------------------------------------------------------------------ */

export function useScale(duration = 350, delay = 0) {
  const opacity = useRef(new Animated.Value(0)).current
  const scale = useRef(new Animated.Value(0.85)).current

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        useNativeDriver: true,
        easing: Easing.out(Easing.back(1.2)),
      }),
      Animated.spring(scale, {
        toValue: 1,
        delay,
        useNativeDriver: true,
        tension: 120,
        friction: 8,
      }),
    ]).start()
  }, [])

  return { style: { opacity, transform: [{ scale }] } }
}

/* ------------------------------------------------------------------ */
/*  usePressScale                                                      */
/* ------------------------------------------------------------------ */

export function usePressScale(activeScale = 0.96) {
  const scale = useRef(new Animated.Value(1)).current

  const onPressIn = () => {
    Animated.spring(scale, {
      toValue: activeScale,
      useNativeDriver: true,
      tension: 300,
      friction: 10,
    }).start()
  }

  const onPressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      tension: 300,
      friction: 10,
    }).start()
  }

  return {
    style: { transform: [{ scale }] },
    handlers: { onPressIn, onPressOut },
  }
}

/* ------------------------------------------------------------------ */
/*  useStaggered                                                       */
/* ------------------------------------------------------------------ */

export function useStaggered(count: number, staggerMs = 60, baseDelay = 0) {
  return Array.from({ length: count }, (_, i) => ({
    style: useSlideUp(20, 350, baseDelay + i * staggerMs).style,
  }))
}

/* ------------------------------------------------------------------ */
/*  usePulse                                                           */
/* ------------------------------------------------------------------ */

export function usePulse(duration = 1200) {
  const opacity = useRef(new Animated.Value(1)).current

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.4,
          duration: duration / 2,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.ease),
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: duration / 2,
          useNativeDriver: true,
          easing: Easing.inOut(Easing.ease),
        }),
      ])
    )
    anim.start()
    return () => anim.stop()
  }, [])

  return { style: { opacity } }
}

/* ------------------------------------------------------------------ */
/*  useShake                                                           */
/* ------------------------------------------------------------------ */

export function useShake() {
  const translateX = useRef(new Animated.Value(0)).current

  const shake = () => {
    Animated.sequence([
      Animated.timing(translateX, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -6, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: -4, duration: 60, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start()
  }

  return {
    shake,
    style: { transform: [{ translateX }] },
  }
}

/* ------------------------------------------------------------------ */
/*  useSlideInOut (banner / toast)                                     */
/* ------------------------------------------------------------------ */

export function useSlideInOut(visible: boolean, distance = 60, duration = 300) {
  const translateY = useRef(new Animated.Value(visible ? 0 : -distance)).current
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: visible ? 0 : -distance,
        duration,
        useNativeDriver: true,
        easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      }),
      Animated.timing(opacity, {
        toValue: visible ? 1 : 0,
        duration,
        useNativeDriver: true,
      }),
    ]).start()
  }, [visible])

  return { style: { opacity, transform: [{ translateY }] } }
}
