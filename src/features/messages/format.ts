import { ApiError } from '@/lib/api/client';
import type { TaskPenalty } from './api';

/** Django's own words for an invalid field (`{"text": ["…"]}`), if it sent any. */
export function fieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError) || error.status !== 400) return undefined;
  const value = (error.body as Record<string, unknown> | null)?.[field];
  return Array.isArray(value) && typeof value[0] === 'string' ? value[0] : undefined;
}

/** How each penalty reads at a glance: none is quiet, conditional asks for a look, a set one stands out. */
export const PENALTY_TONE = {
  none: 'neutral',
  conditional: 'warn',
  configured: 'danger',
  unverified: 'info',
} as const satisfies Record<TaskPenalty, string>;
