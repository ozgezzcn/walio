import X from 'lucide-react-native/icons/x';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  amountInputFromMinor,
  applyAmountKey,
  formatAmountInput,
  type AmountKey,
} from '@/domain/calculations/amountInput';
import { formatMoney, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { parseAmount } from '@/domain/calculations/parseAmount';
import { spacing, touchTargetLarge } from '@/theme/tokens/layout';
import type { AmountSliderOptions } from '@/features/app-shell/ShellContext';
import { AmountSlider } from '@/ui/components/AmountSlider';
import { Button, PrimaryButton } from '@/ui/components/Button';
import { IconButton } from '@/ui/components/IconButton';
import { Keypad } from '@/ui/components/Keypad';
import { BottomSheet } from '@/ui/layout/BottomSheet';
import { FitText } from '@/ui/typography/FitText';
import { Text } from '@/ui/typography/Text';
import { haptics } from '@/utils/haptics';

type Props = {
  visible: boolean;
  title: string;
  subtitle?: string;
  initialMinor: number;
  format: MoneyFormat;
  /** Zero allowed (category limit 0 = tracked without budget, V3). */
  allowZero?: boolean;
  /** Validates the amount; returns a message to show, or null when it can be saved. */
  validate?: (amountMinor: number) => string | null;
  onSubmit: (amountMinor: number) => Promise<void>;
  onClose: () => void;
  slider?: AmountSliderOptions;
  impact?: (amountMinor: number | null) => ReactNode;
  testID?: string;
};

/**
 * Amount entry in a sheet (limits). Exact entry on the keypad; optionally a slider for quick
 * coarse changes and a live impact panel. Parsing is integer-only (P1–P4). Nothing is written
 * until Save; Vazgeç / close discards.
 */
export function AmountSheet({
  visible,
  title,
  subtitle,
  initialMinor,
  format,
  allowZero = false,
  validate,
  onSubmit,
  onClose,
  slider,
  impact,
  testID = 'amount-sheet',
}: Props) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const [input, setInput] = useState(() => amountInputFromMinor(initialMinor, format.exponent));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const parsed = parseAmount(input.length === 0 ? '0' : input, format.exponent);
  const amountMinor = parsed.ok ? parsed.value : null;
  const message = amountMinor === null ? null : (validate?.(amountMinor) ?? null);
  const canSave =
    amountMinor !== null && (allowZero ? amountMinor >= 0 : amountMinor > 0) && !message && !busy;

  const onKey = useCallback(
    (key: AmountKey) => {
      haptics.selection();
      setFailure(null);
      setInput((current) => applyAmountKey(current, key, format.exponent));
    },
    [format.exponent],
  );

  const submit = async () => {
    if (!canSave || amountMinor === null) return;
    setBusy(true);
    try {
      await onSubmit(amountMinor);
      haptics.success();
      onClose();
    } catch {
      haptics.error();
      setFailure(t('expense.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onRequestClose={onClose} closeLabel={t('common.close')} testID={testID}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" color="textSecondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        <IconButton
          icon={X}
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          testID={`${testID}-close`}
        />
      </View>
      <FitText
        testID={`${testID}-display`}
        variant="amountL"
        color={input.length === 0 ? 'textMuted' : 'textPrimary'}
        containerStyle={styles.amount}
        accessibilityLiveRegion="polite"
      >
        {formatAmountInput(input, format)}
      </FitText>
      {slider ? (
        <View style={styles.slider}>
          <AmountSlider
            valueMinor={Math.min(amountMinor ?? 0, slider.maxMinor)}
            maxMinor={slider.maxMinor}
            scaleMinor={slider.scaleMinor}
            stepMinor={slider.stepMinor}
            color={slider.color}
            onChange={(value) => {
              setFailure(null);
              setInput(amountInputFromMinor(value, format.exponent));
            }}
            accessibilityLabel={slider.accessibilityLabel}
            accessibilityValueText={formatMoney(amountMinor ?? 0, format)}
            testID={`${testID}-slider`}
          />
        </View>
      ) : null}
      {impact ? impact(amountMinor) : null}
      <Text
        variant="label"
        color="danger"
        style={styles.message}
        testID={`${testID}-message`}
        accessibilityLiveRegion="polite"
      >
        {failure ?? message ?? ' '}
      </Text>
      <Keypad
        onKey={onKey}
        decimalSeparator={format.decimalSeparator}
        keyHeight={height < 700 ? touchTargetLarge : touchTargetLarge + spacing.sm}
      />
      <View style={styles.save}>
        <View style={styles.cancel}>
          <Button
            label={t('common.cancel')}
            onPress={onClose}
            variant="secondary"
            testID={`${testID}-cancel`}
          />
        </View>
        <View style={styles.flex}>
          <PrimaryButton
            label={t('common.save')}
            onPress={() => void submit()}
            disabled={!canSave}
            loading={busy}
            testID={`${testID}-save`}
          />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, minWidth: 0 },
  amount: { marginTop: spacing.md },
  message: { textAlign: 'center', marginBottom: spacing.sm, minHeight: 20 },
  save: { marginTop: spacing.md, flexDirection: 'row', gap: spacing.sm },
  cancel: { flexShrink: 0 },
  flex: { flex: 1 },
  slider: { marginTop: spacing.sm },
});
