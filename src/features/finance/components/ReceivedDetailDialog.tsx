import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { buttonClass } from '@/components/ui/buttonStyles';
import { Chip } from '@/components/ui/Chip';
import { Dialog } from '@/components/ui/Dialog';
import { QuerySection } from '@/components/ui/QuerySection';
import { useFormat } from '@/lib/i18n/useFormat';
import { safeHref } from '@/lib/url';
import { receivedDetailQuery, type ReceivedDetail } from '../api';
import { useFinanceFormat } from '../format';

/**
 * One paid payment from «دریافت‌ها», read only: what was bought (each line with its discount and
 * credit), how and when the money came, the proof (the bank's message, the gateway's reference or
 * who confirmed the receipt) and every decision on it. Django: `received/<id>/`.
 */
export default function ReceivedDetailDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useTranslation('finance');
  const m = useFinanceFormat();
  const query = useQuery(receivedDetailQuery(id));
  const payment = query.data;
  return (
    <Dialog
      open
      onClose={onClose}
      title={
        payment ? (payment.customer?.name ?? t('receipts.noCustomer')) : t('receivedDetail.title')
      }
      subtitle={t('receivedDetail.invoice', { invoice: m.invoice(id) })}
      closeLabel={t('close')}
    >
      <QuerySection
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      >
        {payment && <Body payment={payment} />}
      </QuerySection>
    </Dialog>
  );
}

function Body({ payment }: { payment: ReceivedDetail }) {
  const { t } = useTranslation('finance');
  const f = useFormat();
  const m = useFinanceFormat();
  const money = (amount: number) => m.money(amount, payment.currency);
  const facts = [
    { key: 'method' as const, value: t(`received.methods.${payment.method}`) },
    {
      key: 'account' as const,
      value: payment.holder
        ? t('receivedDetail.accountOf', {
            account: m.account(payment.account),
            name: payment.holder,
          })
        : m.account(payment.account),
    },
    ...(payment.received_at && payment.received_known
      ? [{ key: 'bankTime' as const, value: f.dateTime(payment.received_at) }]
      : []),
    ...(payment.payment_date
      ? [{ key: 'paidTime' as const, value: f.dateTime(payment.payment_date) }]
      : []),
    ...(payment.seller ? [{ key: 'seller' as const, value: payment.seller }] : []),
  ];
  const proof = payment.deposit
    ? t('receivedDetail.proof.deposit', {
        when: f.dateTime(payment.deposit.occurred_at ?? payment.deposit.received_at),
        device: payment.deposit.device,
      })
    : t(`receivedDetail.proof.${payment.proof.kind}`, {
        ref: f.digits(payment.proof.ref ?? ''),
        name: payment.proof.by ?? t('decision.system'),
      });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="font-display text-display font-bold tabular-nums">
          {money(payment.amount)}
        </span>
        <Chip tone="good" small>
          {t('receivedDetail.paid')}
        </Chip>
      </div>

      <Section title={t('receivedDetail.bought')}>
        {payment.lines.length === 0 ? (
          <p className="m-0 text-sm text-text-2">
            {payment.note || f.list(payment.items.map((item) => t(`items.${item}`)))}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
            {payment.lines.map((line, index) => (
              <li key={index} className="flex flex-col gap-0.5">
                <span className="flex justify-between gap-3">
                  <span className="min-w-0">{line.title}</span>
                  <span className="font-semibold tabular-nums">{money(line.amount)}</span>
                </span>
                {line.before_discount !== null && line.before_discount > line.amount && (
                  <span className="flex justify-between gap-3 text-text-2">
                    <span>
                      {line.discount_code
                        ? t('receivedDetail.discountCode', { code: line.discount_code })
                        : t('receivedDetail.discount')}
                    </span>
                    <span className="tabular-nums">
                      {m.signed('−', line.before_discount - line.amount, payment.currency)}
                    </span>
                  </span>
                )}
                {line.credit > 0 && (
                  <span className="flex justify-between gap-3 text-text-2">
                    <span>{t('receivedDetail.credit')}</span>
                    <span className="tabular-nums">
                      {m.signed('−', line.credit, payment.currency)}
                    </span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t('receivedDetail.payment')}>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
          {facts.map((fact) => (
            <div key={fact.key} className="contents">
              <dt className="text-text-2">{t(`receivedDetail.fact.${fact.key}`)}</dt>
              <dd className="m-0 tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title={t('receivedDetail.proofTitle')}>
        <p className="m-0 text-sm leading-7">{proof}</p>
        {payment.receipt_url && (
          <a
            href={safeHref(payment.receipt_url)}
            target="_blank"
            rel="noreferrer"
            className={buttonClass('outline', 'self-start text-sm')}
          >
            {t('receipts.open')}
          </a>
        )}
      </Section>

      {payment.history.length > 0 && (
        <Section title={t('receipts.history')}>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {payment.history.map((decision) => (
              <li
                key={`${decision.action}-${decision.at}`}
                className="flex flex-wrap justify-between gap-2"
              >
                <span>
                  {t(`decision.${decision.action}`, {
                    name: decision.by ?? t('decision.system'),
                  })}
                  {decision.reason && ` · ${decision.reason}`}
                </span>
                <span className="text-text-2">{f.dateTime(decision.at)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-hair pt-5">
      <h3 className="m-0 text-sm font-bold text-text-2">{title}</h3>
      {children}
    </section>
  );
}
