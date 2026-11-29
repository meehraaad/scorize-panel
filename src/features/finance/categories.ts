import type { ExpenseCategory } from './api';

/**
 * The expense forms' lists (the explain form, the manual expense): kept out of `./api`, which the
 * panel's first load carries for its page data. `Expense.Category` by name: the first seven are the explain form's chips; the rest sit under «بیشتر». */
export const COMMON_CATEGORIES: readonly ExpenseCategory[] = [
  'rent',
  'office',
  'marketing',
  'bank_fee',
  'internal_transfer',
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
