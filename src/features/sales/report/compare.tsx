import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Delta, type GoodWhen } from '@/components/charts/Delta';
import type { Compare, ComparedReport, SalesReport } from './api';
import { useReportFormat } from './format';

/**
 * The page's comparison (board R2Compare): the other range's numbers, and each headline's change
 * as a `Delta` chip whose colour says better or worse, not up or down. Which way is better for each
 * number is listed in lang docs/sales-report/BACKEND.md («Comparison»). Without a comparison every
 * chip and «قبل: N» line is null, so callers render them unconditionally.
 */
export function useComparison(report: Pick<SalesReport, 'compare'> | undefined, compare: Compare) {
  const { t } = useTranslation('sales');
  const format = useReportFormat();
  const other: ComparedReport | null = report?.compare ?? null;
  const kind = compare || 'previous';
  /** «قبل» / «پارسال»: the word before the other number. */
  const word = t(`report.compare.word.${kind}`);
  /** «دورهٔ قبل» / «پارسال» / «بازهٔ دیگر»: the other range in a sentence. */
  const name = t(`report.compare.name.${kind}`);

  const chip = (change: number, text: string, goodWhen: GoodWhen, onHero: boolean): ReactNode => {
    const label =
      change > 0
        ? t('report.compare.aria.up', { text, other: name })
        : change < 0
          ? t('report.compare.aria.down', { text, other: name })
          : t('report.compare.aria.same', { other: name });
    return (
      <Delta
        change={change}
        text={change === 0 ? t('report.compare.same') : text}
        label={label}
        goodWhen={goodWhen}
        onHero={onHero}
      />
    );
  };

  return {
    other,
    name,
    /** «قبل: ۴۹», with the other number already formatted; null without a comparison. */
    before: (value: string) => (other ? t('report.compare.before', { word, value }) : null),
    /** A count or an amount: its change as a share of the other («▲ ۲۴٪»), or the difference
     * (written by `show`: an amount as «۲٫۵۳ میلیارد») when the other was 0. */
    count: (
      now: number,
      then: number | undefined,
      goodWhen: GoodWhen = 'up',
      onHero = false,
      show: (value: number) => string = format.number,
    ) => {
      if (!other || then === undefined) return null;
      const change = now - then;
      const text = then > 0 ? format.percent(Math.abs(change) / then) : show(Math.abs(change));
      return chip(change, text, goodWhen, onHero);
    },
    /** A rate (0–1): its change in percentage points («▲ ۰٫۵ واحد درصد»), never a percent of a percent. */
    points: (
      now: number | null,
      then: number | null | undefined,
      goodWhen: GoodWhen = 'up',
      onHero = false,
    ) => {
      if (!other || now === null || then === null || then === undefined) return null;
      // From the rates as one decimal, so ۴٫۹٪ against ۴٫۴٪ reads ▲ ۰٫۵, as the two numbers do.
      const tenths = (share: number) => Math.round(share * 1000);
      const change = (tenths(now) - tenths(then)) / 10;
      return chip(
        change,
        t('report.compare.points', { n: format.number(Math.abs(change)) }),
        goodWhen,
        onHero,
      );
    },
    /** A number of days («▼ ۶ روز») or of touches («▲ ۱»): the difference itself. */
    difference: (
      now: number | null,
      then: number | null | undefined,
      unit: 'days' | 'plain',
      goodWhen: GoodWhen,
      onHero = false,
    ) => {
      if (!other || now === null || then === null || then === undefined) return null;
      const change = Math.round((now - then) * 10) / 10;
      const n = format.number(Math.abs(change));
      return chip(change, unit === 'days' ? t('report.compare.days', { n }) : n, goodWhen, onHero);
    },
  };
}

export type Comparison = ReturnType<typeof useComparison>;
