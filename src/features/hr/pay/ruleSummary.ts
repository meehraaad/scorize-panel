import { useTranslation } from 'react-i18next';
import { useFormat } from '@/lib/i18n/useFormat';
import type { Calculator, Kpi, PayRule } from './api';
import { useMetricNames } from './metricNames';

/** One rule in a sentence («عدد شاخص: هر واحد بالای ۲، ۱۵۰٬۰۰۰ تومان»), for the rules page and the pay calculation. */
export function useRuleSummary(
  kpis: readonly Pick<Kpi, 'id' | 'name'>[],
  calculators: readonly Calculator[] = [],
) {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const names = useMetricNames();
  const money = (rule: PayRule, amount: number) =>
    rule.amount_unit === 'percent'
      ? t('pay.rules.percentOfBase', { n: f.number(amount) })
      : t('toman', { amount: f.number(amount) });
  return (rule: PayRule) => {
    if (rule.basis === 'calculator') {
      const found = calculators.find((row) => row.key === rule.calculator);
      return names.calculator(rule.calculator, found?.label);
    }
    const what =
      rule.basis === 'score'
        ? t('pay.rules.basis.score')
        : (kpis.find((kpi) => kpi.id === rule.kpi)?.name ?? t('pay.rules.basis.kpi'));
    if (rule.method === 'per_unit')
      return t('pay.rules.perUnitSummary', {
        what,
        amount: money(rule, rule.amount),
        above: f.number(rule.above),
      });
    const steps = rule.steps
      .map((step) =>
        t('pay.rules.stepSummary', {
          range:
            step.to === null
              ? t('pay.rules.fromOnly', { from: f.number(step.from ?? 0) })
              : t('pay.rules.range', { from: f.number(step.from ?? 0), to: f.number(step.to) }),
          amount: money(rule, step.amount),
        }),
      )
      .join('، ');
    return `${what}: ${steps}`;
  };
}
