import { createContext, useContext, type ReactNode } from 'react';

import type { DateRange } from '@/domain/calculations/dateRange';
import type { Category } from '@/domain/models/budget';
import type { CategoryDraft } from '@/features/budget/components/CategoryEditorSheet';
import type { ExpenseRequest } from '@/features/expenses/ExpenseSheet';

export type AmountRequest = {
  title: string;
  subtitle?: string;
  initialMinor: number;
  allowZero?: boolean;
  validate?: (amountMinor: number) => string | null;
  onSubmit: (amountMinor: number) => Promise<void>;
  /** Quick coarse change next to the exact keypad entry (category limits). */
  slider?: AmountSliderOptions;
  /** Live "what changes" panel for the amount being typed (null = not a valid amount yet). */
  impact?: (amountMinor: number | null) => ReactNode;
};

export type AmountSliderOptions = {
  maxMinor: number;
  scaleMinor: number;
  stepMinor: number;
  color: string;
  accessibilityLabel: string;
};

export type CategoryEditorRequest = {
  category: Category | null;
  onSubmit: (draft: CategoryDraft) => Promise<void>;
  onRemove?: () => Promise<void>;
};

export type DateRangeRequest = {
  initial: DateRange | null;
  onApply: (range: DateRange) => void;
  /** Closed without applying. */
  onDismiss: () => void;
};

export type Shell = {
  openDateRange: (request: DateRangeRequest) => void;
  openExpense: (request: ExpenseRequest) => void;
  openAmount: (request: AmountRequest) => void;
  openCategoryEditor: (request: CategoryEditorRequest) => void;
  showSnack: (message: string, undo?: () => void) => void;
  selectTab: (tab: TabKey) => void;
  /** Delay before dashboard values animate (sheet closing first). */
  valueDelay: number;
};

export type TabKey = 'summary' | 'budget' | 'analysis' | 'history';

export const ShellContext = createContext<Shell | null>(null);

export function useShell(): Shell {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error('useShell outside MainShell');
  return shell;
}
