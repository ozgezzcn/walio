import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { moneyFormatFor } from '@/domain/calculations/formatMoney';
import { clampFontScale } from '@/hooks/useDeviceFontScale';
import { ThemeProvider } from '@/theme/providers/ThemeProvider';

import { AnimatedAmount } from './AnimatedAmount';
import { textStyleFor } from './Text';

const tr = moneyFormatFor('tr', '₺', 2);

function Providers({ children }: { children: ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}

type JsonNode = { type: string; props: Record<string, unknown>; children: (JsonNode | string)[] | null };

/** Visible host nodes, depth first (skips the aria-hidden width-measuring copy). */
function nodes(): JsonNode[] {
  const out: JsonNode[] = [];
  const walk = (n: JsonNode | JsonNode[] | string | null) => {
    if (n === null || typeof n === 'string') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.props['aria-hidden'] === true) return;
    out.push(n);
    n.children?.forEach(walk);
  };
  walk(screen.toJSON() as JsonNode | JsonNode[] | null);
  return out;
}

const textNodes = () => nodes().filter((n) => n.type === 'Text');
const textOf = (n: JsonNode) => (n.children ?? []).filter((c) => typeof c === 'string').join('');

const CASES: readonly [number, string][] = [
  [0, '₺0,00'],
  [1, '₺0,01'],
  [999, '₺9,99'],
  [10_000, '₺100,00'],
  [100_000, '₺1.000,00'],
  [1_924_000, '₺19.240,00'],
  [10_000_000, '₺100.000,00'],
  [100_000_000, '₺1.000.000,00'],
  [9_999_999_999, '₺99.999.999,99'],
  [-125_050, '-₺1.250,50'],
];

describe('AnimatedAmount', () => {
  it.each(CASES)('exposes %i minor as the full value %s, never truncated', async (minor, expected) => {
    await render(<AnimatedAmount testID="amount" amountMinor={minor} format={tr} variant="amountXL" fit />, {
      wrapper: Providers,
    });
    const amount = screen.getByTestId('amount');
    expect(amount.props.accessibilityLabel).toBe(expected);
    // No text inside may ever be cut with an ellipsis.
    expect(textNodes().filter((n) => n.props.numberOfLines !== undefined)).toHaveLength(0);
    // Every non-digit character is rendered as-is; every digit has its own 0–9 column.
    const digits = expected.replace(/\D/g, '').length;
    expect(textNodes().filter((n) => textOf(n) === '9')).toHaveLength(digits);
    const statics = textNodes()
      .map(textOf)
      .filter((s) => !/^\d$/.test(s))
      .join('');
    expect(statics).toBe(expected.replace(/\d/g, '').replace('-', '\u2212'));
  });

  it('keeps the decimal part when it is styled separately (hero)', async () => {
    await render(
      <AnimatedAmount
        testID="amount"
        amountMinor={1_924_000}
        format={tr}
        variant="amountXL"
        fractionVariant="title"
      />,
      { wrapper: Providers },
    );
    expect(textNodes().map(textOf)).toContain(',');
    expect(screen.getByTestId('amount').props.accessibilityLabel).toBe('₺19.240,00');
  });
});

describe('fit to width', () => {
  // Jest's mocked device font scale is 2; amounts are capped at 1.5 (D-030), so full size is 38 × 1.5.
  const FULL = 38 * 1.5;

  const fontSizes = () =>
    textNodes()
      .map((n) => (n.props.style as { fontSize?: number }[] | undefined)?.flat?.() ?? [])
      .map((styles) => styles.find((s) => s && typeof s.fontSize === 'number')?.fontSize);

  it('shrinks to the minimum factor when the natural width is far wider, and settles', async () => {
    await render(
      <AnimatedAmount testID="amount" amountMinor={9_999_999_999} format={tr} variant="amountXL" fit />,
      {
        wrapper: Providers,
      },
    );
    const container = screen.getByTestId('amount');
    const measurer = screen.getByTestId('amount-measure', { includeHiddenElements: true });
    await act(async () => {
      fireEvent(container, 'layout', { nativeEvent: { layout: { width: 200, height: 44, x: 0, y: 0 } } });
      fireEvent(measurer, 'contentSizeChange', 400, 44);
    });
    expect(fontSizes()[0]).toBeCloseTo(FULL * 0.6);
    // Re-measuring the unscaled copy reports the same width: no feedback loop.
    await act(async () => {
      fireEvent(measurer, 'contentSizeChange', 400, 44);
    });
    expect(fontSizes()[0]).toBeCloseTo(FULL * 0.6);
    expect(container.props.accessibilityLabel).toBe('₺99.999.999,99');
  });

  it('keeps full size when the amount fits, and ignores hidden (0 width) layouts', async () => {
    await render(<AnimatedAmount testID="amount" amountMinor={100} format={tr} variant="amountXL" fit />, {
      wrapper: Providers,
    });
    const container = screen.getByTestId('amount');
    const measurer = screen.getByTestId('amount-measure', { includeHiddenElements: true });
    await act(async () => {
      fireEvent(container, 'layout', { nativeEvent: { layout: { width: 300, height: 44, x: 0, y: 0 } } });
      fireEvent(measurer, 'contentSizeChange', 120, 44);
      fireEvent(container, 'layout', { nativeEvent: { layout: { width: 0, height: 0, x: 0, y: 0 } } });
    });
    expect(fontSizes()[0]).toBeCloseTo(FULL);
  });
});

describe('font scaling (D-030)', () => {
  it('follows OS scale up to the role cap and never shrinks below 1', () => {
    expect(clampFontScale(0.85, 'text')).toBe(1);
    expect(clampFontScale(1.3, 'amount')).toBe(1.3);
    expect(clampFontScale(2.5, 'text')).toBe(2);
    expect(clampFontScale(2, 'amount')).toBe(1.5);
    expect(clampFontScale(2, 'control')).toBe(1.3);
    expect(clampFontScale(Number.NaN, 'text')).toBe(1);
  });

  it('scales size and line height together so glyphs are never vertically clipped', () => {
    const style = textStyleFor('amountXL', 1.5);
    expect(style.fontSize).toBe(57);
    expect(style.lineHeight).toBe(66);
    expect(style.lineHeight).toBeGreaterThanOrEqual(style.fontSize ?? 0);
  });
});
