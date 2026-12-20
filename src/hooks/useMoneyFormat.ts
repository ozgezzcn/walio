import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { moneyFormatFor, type MoneyFormat } from '@/domain/calculations/formatMoney';
import { CURRENCIES, type CurrencyCode } from '@/domain/models/money';

/** Display format for the active language and the stored currency (TRY before onboarding). */
export function useMoneyFormat(currency: CurrencyCode = 'TRY'): MoneyFormat {
  const { i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'tr';
  return useMemo(() => {
    const info = CURRENCIES[currency];
    return moneyFormatFor(language, info.symbol, info.exponent);
  }, [currency, language]);
}
