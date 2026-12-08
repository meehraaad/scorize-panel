import { useSuspenseQuery } from '@tanstack/react-query';
import type { PayMonth } from '../pay/api';
import { ChangeSheet, type ChangeTarget } from './ChangeSheet';
import { personRowsQuery } from './changeApi';

/** The KPI or rule behind a «تغییر» (only its id is read). */
export type EditRef = { kind: 'kpi'; kpi: { id: number } } | { kind: 'rule'; rule: { id: number } };

/**
 * Finds the full row behind a «تغییر» (who it is for, its months, its metric, how many people its
 * group has) in the person's rows for the month, then opens the change panel. Shown inside a
 * Suspense boundary.
 */
export function EditRule({
  target,
  staff,
  month,
  kpis,
  positionName,
  onClose,
}: {
  target: EditRef;
  staff: { id: number; name: string };
  month: PayMonth;
  kpis: readonly { id: number; name: string; unit?: string }[];
  positionName?: string | null | undefined;
  onClose: () => void;
}) {
  const { data } = useSuspenseQuery(personRowsQuery(staff.id, month));
  let change: ChangeTarget | null = null;
  if (target.kind === 'kpi') {
    const row = data.kpis.find((kpi) => kpi.id === target.kpi.id);
    if (row) change = { kind: 'kpi', row };
  } else {
    const row = data.rules.find((rule) => rule.id === target.rule.id);
    if (row) change = { kind: 'rule', row };
  }
  if (!change) return null;
  return (
    <ChangeSheet
      target={change}
      staff={staff}
      kpis={kpis}
      context={{ firstOpen: data.first_open, everyone: data.everyone, positionName }}
      onClose={onClose}
    />
  );
}
