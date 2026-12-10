import { Chip } from '@/components/ui/Chip';
import { CopyButton } from '@/components/ui/CopyButton';
import { IconButton } from '@/components/ui/IconButton';

/**
 * What the seller does with an invoice they sent (canvas "Finance phase 2", Main: the seller's
 * view): whether the SMS went and the customer opened it, then send it again and copy the link as
 * icon buttons. `send` is absent when the invoice can't go by SMS (another currency than toman:
 * the SMS says toman), so only the link is offered. Text comes ready from the caller.
 */
export function SellerBar({
  sent,
  opened,
  notSent,
  linkOnly,
  send,
  link,
}: {
  /** «پیامک ۱۰:۱۲ فرستاده شد»; null while it was never sent. */
  sent: string | null;
  /** «مشتری باز کرد», once they opened it. */
  opened: string | null;
  /** «پیامک فرستاده نشده», shown while `sent` is null. */
  notSent: string;
  /**
   * Shown instead of `notSent` when it can't go by SMS (no `send`: another currency than toman),
   * so the seller isn't told an SMS is missing that never goes: «فاکتور ارزی؛ لینک را کپی کنید».
   */
  linkOnly?: string | undefined;
  /** `pending` also while the last SMS is still on its way: one click, one SMS. */
  send?: { label: string; pending: boolean; onSend: () => void } | undefined;
  link?: { url: string; label: string } | undefined;
}) {
  const unsent = !send && linkOnly ? linkOnly : notSent;
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {sent ? <Chip tone="info">{sent}</Chip> : <Chip tone="neutral">{unsent}</Chip>}
      {opened && <Chip tone="good">{opened}</Chip>}
      <span className="flex-1" />
      {send && (
        <IconButton
          icon="send"
          aria-label={send.label}
          disabled={send.pending}
          onClick={send.onSend}
        />
      )}
      {link && <CopyButton text={link.url} label={link.label} />}
    </div>
  );
}
