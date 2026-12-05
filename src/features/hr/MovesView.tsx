import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterTabs } from '@/components/ui/Filters';
import { useFormat } from '@/lib/i18n/useFormat';
import { movesQuery, type MoveKind } from './api';
import { MoveCard } from './components/MoveCard';

const ExitDialog = lazy(() =>
  import('./components/FileDialogs').then((module) => ({ default: module.ExitDialog })),
);

type Filter = 'all' | MoveKind;
const FILTERS: readonly Filter[] = ['all', 'entry', 'exit'];

/**
 * «استخدام و جدایی», a tab of the staff page (`?view=moves`): every joining and leaving under
 * way, soonest first, each with its checklist. A joining starts from the page's «کارمند جدید»,
 * a leaving here with «شروع جدایی», the colleague found by name (as from their file).
 */
export default function MovesView() {
  const { t } = useTranslation('hr');
  const f = useFormat();
  const { data } = useSuspenseQuery(movesQuery);
  const [filter, setFilter] = useState<Filter>('all');
  const [exiting, setExiting] = useState(false);
  const rows = data.results.filter((move) => filter === 'all' || move.kind === filter);
  const count = (value: Filter) =>
    data.results.filter((move) => value === 'all' || move.kind === value).length;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          label={t('moves.filter')}
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((value) => ({
            value,
            label: t(value === 'all' ? 'moves.all' : `move.${value}`),
            count: f.number(count(value)),
          }))}
        />
        <Button variant="danger" onClick={() => setExiting(true)}>
          {t('person.exit')}
        </Button>
      </div>
      {exiting && (
        <Suspense fallback={null}>
          <ExitDialog file={null} onClose={() => setExiting(false)} />
        </Suspense>
      )}
      {rows.length === 0 ? (
        <EmptyState variant="card" icon="check">
          {t('moves.empty')}
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((move) => (
            <MoveCard key={move.id} move={move} staff={move.staff} />
          ))}
        </div>
      )}
    </>
  );
}
