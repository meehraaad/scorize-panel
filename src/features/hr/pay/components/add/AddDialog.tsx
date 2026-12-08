import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { SkeletonRows } from '@/components/ui/Skeleton';
import { hasPermission } from '@/lib/auth/roles';
import { useUser } from '@/lib/auth/session';
import { useDirty } from '@/lib/useDirty';
import { HR_PERMISSION, staffQuery } from '../../../api';
import { OnceForm } from './OnceForm';
import { KpiForm, PenaltyForm, RewardForm } from './RuleForms';
import { SalaryForm } from './SalaryForm';
import { EVERYONE, type Person, type WhoValue } from './people';
import { Who } from './Who';

/** The five things «افزودن» adds (canvas «افزودن»). */
export type Kind = 'kpi' | 'reward' | 'penalty' | 'once' | 'salary';
const KINDS: readonly Kind[] = ['kpi', 'reward', 'penalty', 'once', 'salary'];

/**
 * «افزودن» on the staff page: what (a KPI, a reward or penalty rule that runs every month, a one-off
 * line on a month's slips, a salary change from a day), for whom (everyone, positions, teams or some
 * people) and how much, with Django's preview beside the form. Save sends exactly what the preview
 * shows; a refusal (a final month, a repeat, a group that has it) is said in words and the form
 * keeps what was typed. A salary change needs HR's key.
 */
export default function AddDialog({
  onClose,
  initial,
}: {
  onClose: () => void;
  /** Opened from a person's «حقوق و محاسبه» («افزودن به …»): what, for that person alone. */
  initial?: { kind: Kind; staff: number } | undefined;
}) {
  const { t } = useTranslation('hr');
  const user = useUser();
  const hr = hasPermission(user, HR_PERMISSION);
  const staff = useQuery(staffQuery());
  const [kind, setKind] = useState<Kind>(initial?.kind ?? 'kpi');
  const [who, setWho] = useState<WhoValue>(
    initial ? { ...EVERYONE, scope: 'person', staff: [initial.staff] } : EVERYONE,
  );
  const chosen = useDirty({ kind, who });
  const [typed, setTyped] = useState(false);
  const kinds = KINDS.filter((row) => row !== 'salary' || hr);
  const people: Person[] | undefined = staff.data?.results
    .filter((row) => row.is_active)
    .map((row) => ({ id: row.id, name: row.name, position: row.position, team: row.team }));
  const head = (
    <>
      <ChoiceGroup
        legend={t('pay.add.step.what')}
        look="tiles"
        options={kinds.map((value) => ({
          value,
          label: t(`pay.add.kind.${value}`),
          hint: t(`pay.add.kindHint.${value}`),
        }))}
        value={kind}
        onChange={setKind}
      />
      {people && <Who value={who} onChange={setWho} people={people} />}
    </>
  );
  const props = { head, who, people: people ?? [], onDone: onClose };
  return (
    <Dialog
      open
      onClose={onClose}
      guard={chosen || typed}
      title={t('pay.add.title')}
      closeLabel={t('close')}
      size="wide"
    >
      {/* Anything typed in the form below (its fields are its own) keeps a stray tap from closing it */}
      <div className="flex flex-col gap-6" onInput={() => setTyped(true)}>
        <p className="m-0 text-[14px] leading-7 text-text-2">{t('pay.add.lead')}</p>
        {!people ? (
          <SkeletonRows rows={4} />
        ) : kind === 'kpi' ? (
          <KpiForm key="kpi" {...props} />
        ) : kind === 'reward' ? (
          <RewardForm key="reward" {...props} />
        ) : kind === 'penalty' ? (
          <PenaltyForm key="penalty" {...props} />
        ) : kind === 'once' ? (
          <OnceForm key="once" {...props} />
        ) : (
          <SalaryForm key="salary" {...props} />
        )}
      </div>
    </Dialog>
  );
}
