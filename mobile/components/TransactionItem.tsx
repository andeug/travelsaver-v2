import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

interface TransactionItemProps {
  id: string;
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: Date | string;
  icon?: string;
}

export const TransactionItem: React.FC<TransactionItemProps> = ({
  id,
  description,
  amount,
  type,
  category,
  date,
  icon = 'wallet',
}) => {
  const isIncome = type === 'income';
  const displayAmount = isIncome ? `+$${amount}` : `-$${amount}`;
  const amountColor = isIncome ? COLORS.success : COLORS.error;

  const dateObj = typeof date === 'string' ? new Date(date) : date;
  const formattedDate = dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  const iconColor = isIncome ? COLORS.success : COLORS.gray500;

  return (
    <View
      style={styles.container}
      accessibilityLabel={`${description}, ${category}. ${displayAmount} on ${formattedDate}`}
    >
      <View style={[styles.iconContainer, { backgroundColor: `${iconColor}20` }]}>
        <MaterialCommunityIcons name={icon as any} size={24} color={iconColor} />
      </View>

      <View style={styles.content}>
        <Text style={styles.description}>{description}</Text>
        <Text style={styles.category}>{category}</Text>
      </View>

      <View style={styles.rightContent}>
        <Text style={[styles.amount, { color: amountColor }]}>
          {displayAmount}
        </Text>
        <Text style={styles.date}>{formattedDate}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.gray100,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
  },
  description: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gray900,
    marginBottom: 4,
  },
  category: {
    fontSize: 12,
    color: COLORS.gray500,
  },
  rightContent: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  date: {
    fontSize: 12,
    color: COLORS.gray500,
  },
});
