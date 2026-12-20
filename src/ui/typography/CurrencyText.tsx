import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import type { TextVariant } from '@/theme/tokens/typography';

import { FitText } from './FitText';
import { Text, type TextColor } from './Text';

type Props = {
  amountMinor: number;
  format: MoneyFormat;
  variant?: TextVariant;
  color?: TextColor;
  /** Shrinks to the row width instead of wrapping or clipping (D-035). */
  fit?: boolean;
  /** Prefix a plus sign on positive values (income-like deltas, never on balances). */
  signed?: boolean;
  testID?: string;
};

/**
 * Static formatted amount. Use `AnimatedAmount` where a value changes in front of the user;
 * this one is for lists and labels. Screen readers get the same full string.
 */
export function CurrencyText({
  amountMinor,
  format,
  variant = 'amountS',
  color = 'textPrimary',
  fit = false,
  signed = false,
  testID,
}: Props) {
  const text = `${signed && amountMinor > 0 ? '+' : ''}${formatMoney(amountMinor, format)}`;
  if (fit) {
    return (
      <FitText variant={variant} color={color} testID={testID} accessibilityLabel={text}>
        {text}
      </FitText>
    );
  }
  return (
    <Text variant={variant} color={color} testID={testID} accessibilityLabel={text}>
      {text}
    </Text>
  );
}
