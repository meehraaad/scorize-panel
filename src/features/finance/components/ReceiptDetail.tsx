import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Icon } from '@/components/ui/Icon';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Notice } from '@/components/ui/Notice';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import type { ReceiptRow } from '../api';
import { financeError } from '../errors';
import { useFinanceFormat } from '../format';
import { useConfirmReceipt, useDeclineReceipt } from '../mutations';

const ReasonDialog = lazy(() => import('./ReasonDialog'));
/** The usual reasons a receipt is declined: one tap fills the reason. */
const PRESETS = ['amount', 'unreadable', 'otherAccount'] as const;

/**
 * One card transfer in the queue: what was sold and by whom, the receipt, how it compares with the
 * bank's messages, and the decision. Someone who sold it, sent its receipt or pays it can't decide
 * (`can_decide`; Django refuses it too). Confirming with a matching deposit proves when the money
 * landed; with none, the reviewer checks the account statement.
 */
export function ReceiptDetail({
  receipt,
  onDone,
  inSheet = false,
}: {
  receipt: ReceiptRow;
  onDone: () => void;
  /** In a phone's sheet, whose title names the item. */
  inSheet?: boolean;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const confirm = useConfirmReceipt();
  const decline = useDeclineReceipt();
  // The fitting deposits come with the row, whichever page of the deposits list they are on.
  const matching = receipt.match.rows;
  const only = matching.length === 1 ? matching[0] : undefined;
  const [chosen, setChosen] = useState<string | null>(only ? String(only.id) : null);
  const [declining, setDeclining] = useState(false);
  const state = receipt.match.state;
  const shown = matching.find((deposit) => String(deposit.id) === chosen) ?? matching[0];
  // A payment with no receipt is in the queue only because a deposit fits it: confirm needs one.
  const needsDeposit = receipt.status === 'waiting' || state === 'several';
  const locked = !receipt.can_decide;
  const failed = (error: unknown) => toast.error(t(financeError(error)));

  const compare = [
    {
      key: 'amount' as const,
      invoice: m.toman(receipt.amount),
      bank: shown ? m.toman(shown.amount) : null,
    },
    {
      key: 'account' as const,
      invoice: m.account(receipt.account),
      bank: shown ? m.account(shown.account) : null,
    },
    {
      key: 'time' as const,
      invoice: t('compare.after', { when: f.dateTime(receipt.created_at) }),
      bank: shown ? f.dateTime(shown.occurred_at ?? shown.received_at) : null,
    },
  ];

  const banner = {
    one: { tone: 'bg-good-tint text-good', icon: 'check' },
    none: { tone: 'bg-warn-tint text-warn', icon: 'alert' },
    several: { tone: 'bg-info-tint text-info', icon: 'info' },
  }[state] as { tone: string; icon: 'check' | 'alert' | 'info' };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] text-text-2">
            {t('receipts.meta', {
              title: receipt.title || t(`items.${receipt.items[0] ?? 'general'}`),
              invoice: m.invoice(receipt.id),
            })}
            {receipt.seller && ` · ${t('receipts.seller', { name: receipt.seller })}`}
          </span>
          {!inSheet && (
            <h2 className="m-0 font-display text-[22px] font-extrabold">
              {receipt.customer?.name ?? t('receipts.noCustomer')}
            </h2>
          )}
        </div>
        <span className="flex flex-col items-end">
          <strong className="text-[30px] leading-[1.1] font-extrabold tabular-nums">
            {f.number(receipt.amount)}
          </strong>
          <span className="text-[13px] text-text-2">{t('currency.toman')}</span>
        </span>
      </div>

      <div className={`flex items-start gap-3 rounded-2xl px-4 py-3.5 ${banner.tone}`}>
        <Icon name={banner.icon} size={22} className="mt-0.5 flex-none" />
        <span className="flex flex-col gap-0.5">
          <strong className="text-sm">
            {state === 'one'
              ? t('match.hint.one')
              : t(`match.long.${state}`, { n: f.number(matching.length) })}
          </strong>
          {state !== 'one' && (
            <span className="text-[13px] leading-6">{t(`match.hint.${state}`)}</span>
          )}
        </span>
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex min-h-60 flex-[1_1_200px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-2 bg-canvas p-4 text-center text-[13px] text-text-2">
          <Icon name="image" size={34} />
          {receipt.receipt_url ? (
            <>
              <a
                href={safeHref(receipt.receipt_url)}
                target="_blank"
                rel="noreferrer"
                className={buttonClass('outline', 'text-sm')}
              >
                {t('receipts.open')}
              </a>
              <span className="text-xs leading-6">
                {t(`receipts.uploadedBy.${receipt.uploaded_by?.kind ?? 'unknown'}`, {
                  name: receipt.uploaded_by?.name ?? '',
                })}
                {receipt.uploaded_at && ` · ${f.timeAgo(receipt.uploaded_at)}`}
              </span>
            </>
          ) : (
            <span className="leading-6">{t('receipts.noReceipt')}</span>
          )}
        </div>
        <table
          className="flex-[1_1_240px] border-collapse self-start overflow-hidden rounded-2xl text-[13px] shadow-[inset_0_0_0_1px_var(--hair)]"
          aria-label={t('compare.label')}
        >
          <thead>
            <tr className="bg-canvas text-[12px] text-text-2">
              <th scope="col" className="w-[70px] px-3.5 py-2.5 text-start font-medium">
                <span className="sr-only">{t('compare.what')}</span>
              </th>
              <th scope="col" className="px-2 py-2.5 text-start font-medium">
                {t('compare.invoice')}
              </th>
              <th scope="col" className="px-2 py-2.5 text-start font-medium">
                {t('compare.bank')}
              </th>
            </tr>
          </thead>
          <tbody>
            {compare.map((row) => (
              <tr key={row.key} className="shadow-[inset_0_1px_0_var(--hair)]">
                <th scope="row" className="px-3.5 py-3 text-start font-normal text-text-2">
                  {t(`compare.${row.key}`)}
                </th>
                <td className="px-2 py-3 font-semibold tabular-nums">{row.invoice}</td>
                <td
                  className={`px-2 py-3 font-semibold tabular-nums ${row.bank ? '' : 'text-text-2'}`}
                >
                  <span className="flex items-center gap-1.5">
                    {row.bank && state === 'one' && (
                      <Icon name="check" size={14} className="flex-none text-good" />
                    )}
                    {row.bank ?? t('compare.none')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {state === 'several' && !locked && (
        <ChoiceGroup
          legend={t('receipts.pickDeposit')}
          look="cards"
          value={chosen}
          onChange={setChosen}
          options={matching.map((deposit) => ({
            value: String(deposit.id),
            label: f.dateTime(deposit.occurred_at ?? deposit.received_at),
            hint: t('receipts.depositFrom', { device: deposit.device }),
          }))}
        />
      )}

      {locked && (
        <Notice tone="info">
          {receipt.mine || !receipt.holder
            ? t('receipts.locked')
            : t('receipts.lockedHolder', { name: receipt.holder })}
        </Notice>
      )}

      <div className="flex flex-wrap gap-3">
        <Button
          size="lg"
          shape="rounded"
          className="flex-[1_1_240px] font-extrabold"
          disabled={locked || confirm.isPending || (needsDeposit && chosen === null)}
          onClick={() =>
            confirm.mutate(
              { id: receipt.id, deposit: chosen === null ? undefined : Number(chosen) },
              {
                onSuccess: () => {
                  toast.success(t('receipts.confirmed'));
                  onDone();
                },
                onError: failed,
              },
            )
          }
        >
          <Icon name="check" size={20} />
          {t(`receipts.confirm.${state === 'none' ? 'manual' : state}`)}
        </Button>
        {receipt.status === 'receipt' && (
          <Button
            size="lg"
            shape="rounded"
            className="flex-[0_1_160px]"
            variant="outline"
            disabled={locked || confirm.isPending}
            onClick={() => setDeclining(true)}
          >
            {t('receipts.declineAction')}
          </Button>
        )}
      </div>
      {!locked && receipt.mine && receipt.account && (
        <p className="m-0 flex items-center gap-1.5 text-[12px] text-text-2">
          <Icon name="lock" size={14} />
          {t('receipts.yours', { account: m.account(receipt.account) })}
        </p>
      )}
      {declining && (
        <Suspense fallback={null}>
          <ReasonDialog
            title={t('receipts.declineTitle', {
              name: receipt.customer?.name ?? t('receipts.noCustomer'),
            })}
            subtitle={t('receipts.declineConfirm')}
            confirmLabel={t('receipts.decline')}
            hint={t('receipts.reasonHint')}
            maxLength={500}
            presets={PRESETS.map((key) => t(`receipts.preset.${key}`))}
            pending={decline.isPending}
            onClose={() => setDeclining(false)}
            onSubmit={(reason) =>
              decline.mutate(
                { id: receipt.id, reason },
                {
                  onSuccess: () => {
                    toast.success(t('receipts.declined'));
                    setDeclining(false);
                    onDone();
                  },
                  onError: failed,
                },
              )
            }
          />
        </Suspense>
      )}

      {receipt.history.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-sm font-semibold text-text-2">{t('receipts.history')}</h3>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {receipt.history.map((decision) => (
              <li
                key={`${decision.action}-${decision.at}`}
                className="flex flex-wrap justify-between gap-2"
              >
                <span>
                  {t(`decision.${decision.action}`, { name: decision.by ?? t('decision.system') })}
                  {decision.reason && ` (${decision.reason})`}
                </span>
                <span className="text-text-2 tabular-nums">{f.dateTime(decision.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
