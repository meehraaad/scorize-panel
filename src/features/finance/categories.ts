import type { ExpenseCategory } from './api';

/**
 * The expense forms' lists (the explain form, the manual expense): kept out of `./api`, which the
 * panel's first load carries for its page data. `Expense.Category` by name: the first six are
 * the forms' chips; the rest sit under «بیشتر». «جیب به جیب» is in neither: only a cash
 * handover's own side has it, and Django refuses it from a person.
 */
export const COMMON_CATEGORIES: readonly ExpenseCategory[] = [
  'rent',
  'office',
  'marketing',
  'bank_fee',
  'refund',
  'other',
];
export const MORE_CATEGORIES: readonly ExpenseCategory[] = [
  'cash',
  'writing_staff',
  'exchange',
  'salary',
  'insurance_premium',
  'tax',
  'mortgage',
  'technical',
  'shareholder_interest',
  'ceo_salary',
];

/** An invoice, a receipt or its photo (Django checks the bytes too). */
export const EXPENSE_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_EXPENSE_FILE_BYTES = 10 * 1024 * 1024;
