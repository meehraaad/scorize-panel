import { useTranslation } from 'react-i18next';
import { ApiError } from '@/lib/api/client';
import { TOMAN, useFormat } from '@/lib/i18n/useFormat';
import { isSystemSource } from '@/lib/leads/api';
import { scoreBand, type LeadStage } from '@/lib/sales/api';
import type { PaymentRow } from './api/payments';

const MINUTE = 60_000;
const DAY = 86_400_000;

const startOfDay = (value: Date) => {
  const day = new Date(value);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
};

/** Whole calendar days from `value` to today (0 = today). */
export const daysOverdue = (value: string, now = Date.now()) =>
  Math.round((startOfDay(new Date(now)) - startOfDay(new Date(value))) / DAY);

/** Wording shared by the sales pages: scores, follow-up dates, amounts, ages. */
/** Django's 409 `sms_in_flight`: the invoice's last SMS is still on its way, so nothing was sent. */
export function inFlight(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 409) return false;
  return (error.body as { code?: string } | null)?.code === 'sms_in_flight';
}

export function useSalesFormat() {
  const { t } = useTranslation('sales');
  const f = useFormat();

  const duration = (minutes: number) => {
    if (minutes < 60) return t('board.age.minutes', { n: f.number(minutes) });
    if (minutes < 24 * 60) return t('board.age.hours', { n: f.number(Math.round(minutes / 60)) });
    return t('board.age.days', { n: f.number(Math.round(minutes / (24 * 60))) });
  };

  return {
    /** The invoice's last SMS is still on its way (asked for, queued): another click would send it twice. */
    smsInFlight: (factor: PaymentRow['factor']) =>
      factor?.state === 'requested' || factor?.state === 'submitted',
    invoiceSms: (factor: PaymentRow['factor']) => {
      if (!factor) return null;
      if (factor.state === 'failed') return t('sell.done.smsFailed');
      if (factor.state === 'requested' || factor.state === 'submitted')
        return t('sell.done.smsQueued');
      return t('payments.invoice.sent', { when: f.timeAgo(factor.sent_at) });
    },
    /** A lead's source: a system one by the dictionary, a marketing team source by its name. */
    source: ({ source, source_label }: { source: string; source_label?: string | null }) =>
      source_label ?? (isSystemSource(source) ? t(`source.${source}`) : source),
    /**
     * Whose a row is, on a sales manager's lists ("Seller: Sara", "No seller"); null for a seller,
     * whose lists hold only their own.
     */
    owner: (seller: string | null | undefined) =>
      seller === null || seller === undefined
        ? null
        : seller
          ? t('owner.of', { name: seller })
          : t('owner.none'),
    /** "Hot · 86". */
    score: (score: number) =>
      t('score', { band: t(`band.${scoreBand(score)}`), score: f.number(score) }),
    /** "110 million toman" (amounts on cards and summaries). */
    millions: (toman: number) =>
      t('millionToman', { n: f.number(Math.round((toman / 1_000_000) * 10) / 10) }),
    toman: (toman: number) => t('toman', { amount: f.number(toman) }),
    /** An amount in its currency: the toman in millions ("110 million toman"), else "4,000 euros". */
    inCurrency: (value: number, currency: string) =>
      currency === TOMAN
        ? t('millionToman', { n: f.number(Math.round((value / 1_000_000) * 10) / 10) })
        : f.moneyName(value, currency),
    /** An exact amount in its currency: "70,000,000 toman", "4,000 euros" (S74). */
    exact: (value: number, currency: string) =>
      currency === TOMAN ? t('toman', { amount: f.number(value) }) : f.moneyName(value, currency),
    percent: (share: number) => t('percent', { n: f.number(Math.round(share * 100)) }),
    minutes: (n: number) => t('minutes', { n: f.number(n) }),
    /**
     * When to follow up, and whether it is late: "Now" for a lead nobody called, "2 days overdue",
     * "Today 11:00", or a date and time.
     */
    due: (
      followUp: string | null,
      stage: LeadStage,
      contacted: boolean,
    ): { text: string; urgent: boolean } => {
      if (stage === 'new' && !contacted) return { text: t('due.now'), urgent: true };
      if (!followUp || stage === 'won' || stage === 'lost')
        return { text: t('due.none'), urgent: false };
      const late = daysOverdue(followUp);
      if (late > 0) return { text: t('due.overdue', { n: f.number(late) }), urgent: true };
      if (late === 0) {
        const past = new Date(followUp).getTime() < Date.now();
        return { text: t('due.today', { time: f.time(followUp) }), urgent: past };
      }
      return {
        text: t('due.later', { date: f.dateShort(followUp), time: f.time(followUp) }),
        urgent: false,
      };
    },
    /** How long ago, without the clock time: "4 minutes", "5 hours", "9 days". */
    age: (since: string) =>
      duration(Math.max(0, Math.round((Date.now() - new Date(since).getTime()) / MINUTE))),
    /** A number of minutes, in the largest whole unit. */
    duration,
  };
}
