/**
 * Money formatting from integer minor units (DOMAIN_RULES P5–P6).
 * Implemented without Intl so the same function runs on the JS thread and inside
 * Reanimated worklets (animated counters) and always produces identical output.
 */

export type MoneyFormat = {
  symbol: string;
  symbolPosition: 'prefix' | 'suffix';
  groupSeparator: string;
  decimalSeparator: string;
  exponent: number;
};

export type MoneyParts = {
  sign: '' | '-';
  symbol: string;
  major: string;
  /** Includes the decimal separator, e.g. ",50". Empty when exponent is 0. */
  fraction: string;
};

export function formatMoneyParts(amountMinor: number, format: MoneyFormat): MoneyParts {
  'worklet';
  const negative = amountMinor < 0;
  const abs = negative ? -amountMinor : amountMinor;
  let factor = 1;
  for (let i = 0; i < format.exponent; i += 1) factor *= 10;
  const majorValue = Math.floor(abs / factor);
  const minorValue = abs - majorValue * factor;

  const digits = String(majorValue);
  let grouped = '';
  for (let i = 0; i < digits.length; i += 1) {
    const fromEnd = digits.length - i;
    grouped += digits.charAt(i);
    if (fromEnd > 1 && (fromEnd - 1) % 3 === 0) grouped += format.groupSeparator;
  }

  let fraction = '';
  if (format.exponent > 0) {
    let minorDigits = String(minorValue);
    while (minorDigits.length < format.exponent) minorDigits = `0${minorDigits}`;
    fraction = `${format.decimalSeparator}${minorDigits}`;
  }

  return { sign: negative ? '-' : '', symbol: format.symbol, major: grouped, fraction };
}

export function formatMoney(amountMinor: number, format: MoneyFormat): string {
  'worklet';
  const p = formatMoneyParts(amountMinor, format);
  return format.symbolPosition === 'prefix'
    ? `${p.sign}${p.symbol}${p.major}${p.fraction}`
    : `${p.sign}${p.major}${p.fraction} ${p.symbol}`;
}

/** Display formats per language. TRY in Turkish: ₺40.000,00 */
export function moneyFormatFor(language: 'tr' | 'en', symbol: string, exponent: number): MoneyFormat {
  return language === 'tr'
    ? { symbol, symbolPosition: 'prefix', groupSeparator: '.', decimalSeparator: ',', exponent }
    : { symbol, symbolPosition: 'prefix', groupSeparator: ',', decimalSeparator: '.', exponent };
}
