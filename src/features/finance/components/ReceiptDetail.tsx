import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { ChoiceGroup, TextAreaField } from '@/components/ui/Choices';
import { InlineConfirm } from '@/components/ui/InlineConfirm';
import { Notice } from '@/components/ui/Notice';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { safeHref } from '@/lib/url';
import type { Deposit, ReceiptRow } from '../api';
import { financeError } from '../errors';
import { MATCH_TONE, useFinanceFormat } from '../format';
import { useConfirmReceipt, useDeclineReceipt } from '../mutations';

/**
 * One card transfer in the queue: what was sold and by whom, the receipt, how it compares with the
 * bank's messages, and the decision. Someone who sold it, sent its receipt or pays it can't decide
 * (`can_decide`; Django refuses it too). Confirming with a matching deposit proves when the money
 * landed; with none, the reviewer checks the account statement.
 */
export function ReceiptDetail({
  receipt,
  deposits,
  onDone,
  inSheet = false,
}: {
  receipt: ReceiptRow;
  /** The open deposits loaded with the page, to compare the matching ones. */
  deposits: Deposit[];
  onDone: () => void;
  /** In a phone's sheet, whose title names the item. */
  inSheet?: boolean;
}) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const confirm = useConfirmReceipt();
  const decline = useDeclineReceipt();
  const matching = receipt.match.deposits;
  const [chosen, setChosen] = useState<string | null>(
    matching.length === 1 ? String(matching[0]) : null,
  );
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  const state = receipt.match.state;
  const known = matching.map((id) => deposits.find((deposit) => deposit.id === id));
  const shown = known.find((deposit) => deposit && String(deposit.id) === chosen) ?? known[0];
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          {!inSheet && (
            <h2 className="m-0 font-display text-lg font-bold">
              {receipt.customer?.name ?? t('receipts.noCustomer')}
            </h2>
          )}
          <span className="text-sm text-text-2">
            {t('receipts.meta', {
              title: receipt.title || t(`items.${receipt.items[0] ?? 'general'}`),
              invoice: m.invoice(receipt.id),
            })}
            {receipt.seller && ` · ${t('receipts.seller', { name: receipt.seller })}`}
          </span>
        </div>
        <span className="font-display text-xl font-bold tabular-nums">
          {m.toman(receipt.amount)}
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-2 rounded-2xl bg-canvas p-4">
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
              <span className="text-xs leading-6 text-text-2">
                {t(`receipts.uploadedBy.${receipt.uploaded_by?.kind ?? 'unknown'}`, {
                  name: receipt.uploaded_by?.name ?? '',
                })}
                {receipt.uploaded_at && ` · ${f.timeAgo(receipt.uploaded_at)}`}
              </span>
            </>
          ) : (
            <span className="text-sm leading-6 text-text-2">{t('receipts.noReceipt')}</span>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={MATCH_TONE[state]}>
              {t(`match.long.${state}`, { n: f.number(matching.length) })}
            </Chip>
          </div>
          <p className="m-0 text-sm leading-7 text-text-2">{t(`match.hint.${state}`)}</p>
          <table className="w-full border-collapse text-sm" aria-label={t('compare.label')}>
            <thead>
              <tr className="text-xs text-text-2">
                <th scope="col" className="py-1.5 text-start font-medium">
                  <span className="sr-only">{t('compare.what')}</span>
                </th>
                <th scope="col" className="py-1.5 text-start font-medium">
                  {t('compare.invoice')}
                </th>
                <th scope="col" className="py-1.5 text-start font-medium">
                  {t('compare.bank')}
                </th>
              </tr>
            </thead>
            <tbody>
              {compare.map((row) => (
                <tr key={row.key} className="shadow-[inset_0_1px_0_var(--hair)]">
                  <th scope="row" className="py-2 pe-3 text-start font-normal text-text-2">
                    {t(`compare.${row.key}`)}
                  </th>
                  <td className="py-2 pe-3 tabular-nums">{row.invoice}</td>
                  <td className={`py-2 tabular-nums ${row.bank ? '' : 'text-text-2'}`}>
                    {row.bank ?? t('compare.none')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {state === 'several' && !locked && (
        <ChoiceGroup
          legend={t('receipts.pickDeposit')}
          look="cards"
          value={chosen}
          onChange={setChosen}
          options={known.flatMap((deposit, index) =>
            deposit
              ? [
                  {
                    value: String(deposit.id),
                    label: f.dateTime(deposit.occurred_at ?? deposit.received_at),
                    hint: t('receipts.depositFrom', { device: deposit.device }),
                  },
                ]
              : [
                  {
                    value: String(matching[index]),
                    label: t('deposits.rowLabel', { id: f.digits(String(matching[index])) }),
                  },
                ],
          )}
        />
      )}

      {locked && <Notice tone="info">{t('receipts.locked')}</Notice>}

      {declining ? (
        <InlineConfirm
          message={t('receipts.declineConfirm')}
          confirmLabel={t('receipts.decline')}
          cancelLabel={t('cancel')}
          pending={decline.isPending}
          onCancel={() => setDeclining(false)}
          onConfirm={() => {
            if (!reason.trim()) {
              toast.error(t('receipts.reasonNeeded'));
              return;
            }
            decline.mutate(
              { id: receipt.id, reason: reason.trim() },
              {
                onSuccess: () => {
                  toast.success(t('receipts.declined'));
                  onDone();
                },
                onError: failed,
              },
            );
          }}
        >
          <TextAreaField
            label={t('receipts.reason')}
            hint={t('receipts.reasonHint')}
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </InlineConfirm>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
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
            {t(`receipts.confirm.${state === 'none' ? 'manual' : state}`)}
          </Button>
          {receipt.status === 'receipt' && (
            <Button variant="danger" disabled={locked} onClick={() => setDeclining(true)}>
              {t('receipts.declineAction')}
            </Button>
          )}
        </div>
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
