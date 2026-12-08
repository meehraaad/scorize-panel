import type { ServiceKind, StageBody } from '../../api';

/** One stage row while it is being edited; `row` keeps the list stable while rows move. */
export interface StageRow {
  row: string;
  id?: number;
  name: string;
  country: number | null;
  final: boolean;
  /** Open services at it now (0 for a new row). */
  services: number;
  removable: boolean;
}

/** The unsaved state of one kind: its fields and its stages, saved together with one PATCH. */
export interface KindDraft {
  name: string;
  team: string | null;
  needs_country: boolean;
  is_active: boolean;
  stages: StageRow[];
}

export const draftOf = (kind: ServiceKind): KindDraft => ({
  name: kind.name,
  team: kind.team,
  needs_country: kind.needs_country,
  is_active: kind.is_active,
  stages: kind.stages.map((stage) => ({
    row: `s${String(stage.id)}`,
    id: stage.id,
    name: stage.name,
    country: stage.country?.id ?? null,
    final: stage.final,
    services: stage.services,
    removable: stage.removable,
  })),
});

const FIELDS = ['name', 'team', 'needs_country', 'is_active'] as const;

/** How many of the stages differ from the saved ones: added, removed, renamed, moved, … each once. */
function stageChanges(kind: ServiceKind, rows: StageRow[]): number {
  const kept = new Set(rows.flatMap((row) => (row.id === undefined ? [] : [row.id])));
  const removed = kind.stages.filter((stage) => !kept.has(stage.id)).length;
  const saved = kind.stages.filter((stage) => kept.has(stage.id));
  const others = rows.filter((row) => row.id !== undefined);
  let changed = 0;
  rows.forEach((row) => {
    if (row.id === undefined) {
      changed += 1;
      return;
    }
    const stage = kind.stages.find((one) => one.id === row.id);
    if (!stage) {
      changed += 1;
      return;
    }
    // Moved: its place among the stages that stay is not the same.
    const moved = saved.indexOf(stage) !== others.indexOf(row);
    if (
      moved ||
      stage.name !== row.name ||
      (stage.country?.id ?? null) !== row.country ||
      stage.final !== row.final
    )
      changed += 1;
  });
  return removed + changed;
}

/** The board's «n تغییر ذخیره نشده»: each field and each stage that differs counts once. */
export function changesOf(kind: ServiceKind, draft: KindDraft): { fields: number; stages: number } {
  return {
    fields: FIELDS.filter((field) => draft[field] !== kind[field]).length,
    stages: stageChanges(kind, draft.stages),
  };
}

export const stagesBody = (rows: StageRow[]): StageBody[] =>
  rows.map(({ id, name, country, final }) => ({
    ...(id !== undefined && { id }),
    name: name.trim(),
    country,
    final,
  }));

/** Where «افزودن مرحله» puts a new stage: after the last stage that isn't a final one. */
export function insertAt(rows: StageRow[]): number {
  let at = 0;
  rows.forEach((row, index) => {
    if (!row.final) at = index + 1;
  });
  return at;
}
