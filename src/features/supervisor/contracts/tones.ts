import type { ChipTone } from '@/components/ui/Chip';

/** A colour per kind of service, so a customer's services read at a glance; others are neutral. */
const KIND_TONE: Record<string, ChipTone> = {
  admission: 'primary',
  correspondence: 'info',
  search: 'warn',
  visa: 'good',
};
export const kindTone = (kind: string): ChipTone => KIND_TONE[kind] ?? 'neutral';
