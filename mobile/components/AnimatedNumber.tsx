import React, { useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet, TextStyle } from 'react-native';

interface AnimatedNumberProps {
  value: number;
  type: 'currency' | 'count' | 'percent';
  duration?: number;
  prefix?: string;
  suffix?: string;
  style?: TextStyle;
}

function formatValue(
  num: number,
  type: 'currency' | 'count' | 'percent',
  prefix?: string,
  suffix?: string,
): string {
  let formatted: string;

  switch (type) {
    case 'currency':
      formatted = `${prefix || 'KES'} ${Math.round(num).toLocaleString()}`;
      break;
    case 'percent':
      formatted = `${Math.round(num)}%`;
      break;
    case 'count':
    default:
      formatted = Math.round(num).toLocaleString();
      break;
  }

  if (type !== 'currency' && prefix) {
    formatted = `${prefix}${formatted}`;
  }
  if (suffix) {
    formatted = `${formatted}${suffix}`;
  }

  return formatted;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  type,
  duration = 600,
  prefix,
  suffix,
  style,
}) => {
  const animatedValue = useRef(new Animated.Value(value)).current;
  const displayRef = useRef(value);
  const [display, setDisplay] = React.useState(() =>
    formatValue(value, type, prefix, suffix),
  );

  useEffect(() => {
    const listener = animatedValue.addListener(({ value: v }) => {
      displayRef.current = v;
      setDisplay(formatValue(v, type, prefix, suffix));
    });

    Animated.timing(animatedValue, {
      toValue: value,
      duration,
      useNativeDriver: false,
    }).start();

    return () => {
      animatedValue.removeListener(listener);
    };
  }, [value, type, prefix, suffix, duration, animatedValue]);

  return (
    <Text
      style={style}
      accessibilityLabel={formatValue(value, type, prefix, suffix)}
      accessibilityRole="text"
    >
      {display}
    </Text>
  );
};
