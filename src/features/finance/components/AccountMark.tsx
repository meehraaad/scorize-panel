import type { MaskedAccount } from '../api';

/** Each bank's own tint, so an account is told apart at a glance (the rest share one). */
const TINTS: Record<string, string> = {
  ملت: 'bg-danger-tint text-danger',
  سامان: 'bg-info-tint text-info',
  پاسارگاد: 'bg-warn-tint text-warn',
  ملی: 'bg-good-tint text-good',
};

/**
 * An account's small square mark in lists: its bank's first letters on the bank's tint (a cash box
 * or an account without a known bank: its name's first letter). The name beside it is what people
 * read; this only helps the eye.
 */
export function AccountMark({ account }: { account: Pick<MaskedAccount, 'bank' | 'name'> }) {
  const label = account.bank ? account.bank.slice(0, 3) : account.name.trim().slice(0, 1);
  return (
    <span
      aria-hidden="true"
      className={`flex size-10 flex-none items-center justify-center rounded-xl text-[13px] font-bold ${
        TINTS[account.bank] ?? 'bg-tint text-primary-text'
      }`}
    >
      {label}
    </span>
  );
}
