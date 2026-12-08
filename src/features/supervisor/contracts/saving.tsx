import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/lib/api/client';
import { toast } from '@/lib/toast';
import { useBulkOwners, useUndoOwners, type OwnerChange, type OwnersResult } from '../api';

/** How long «برگرداندن» stays on the toast (the board's 7 s; lang keeps it possible for 10 minutes). */
export const UNDO_MS = 7000;

interface SaveInput {
  items: OwnerChange[];
  removePrevious?: boolean;
  notify?: boolean;
}

interface Saving {
  /** Saves owners; on success a toast with `title(result)` and «برگرداندن», then `onDone`. */
  save: (input: SaveInput, title: (result: OwnersResult) => string, onDone?: () => void) => void;
  pending: boolean;
}

const SavingContext = createContext<Saving | null>(null);

/**
 * Owner changes on the contracts page go through the page, not the row or dialog that asked: a
 * row can leave the list as soon as the list refreshes, and its toast and undo must stay.
 */
export function OwnersSaving({ children }: { children: ReactNode }) {
  const { t } = useTranslation('supervisor');
  const bulk = useBulkOwners();
  const undo = useUndoOwners();

  const value = useMemo<Saving>(
    () => ({
      pending: bulk.isPending,
      save: ({ items, removePrevious = false, notify = false }, title, onDone) =>
        bulk.mutate(
          { items, removePrevious, notify },
          {
            onSuccess: (result) => {
              const undoToken = result.undo;
              const id = toast.success(title(result), {
                duration: UNDO_MS,
                action:
                  result.changed > 0 && undoToken
                    ? {
                        label: t('contracts.undo.button'),
                        run: () => {
                          toast.dismiss(id);
                          undo.mutate(undoToken, {
                            onSuccess: () => toast.success(t('contracts.undo.done')),
                            onError: (error) =>
                              toast.error(
                                error instanceof ApiError && error.status === 409
                                  ? t('contracts.undo.changed')
                                  : t('saveError'),
                              ),
                          });
                        },
                      }
                    : undefined,
              });
              onDone?.();
            },
            onError: (error) =>
              toast.error(
                error instanceof ApiError && error.status === 409
                  ? t('services.dialog.closed')
                  : t('saveError'),
              ),
          },
        ),
    }),
    // `mutate` is stable; the pending flag is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bulk.isPending, t],
  );
  return <SavingContext value={value}>{children}</SavingContext>;
}

export function useOwnersSaving(): Saving {
  const saving = useContext(SavingContext);
  if (!saving) throw new Error('useOwnersSaving outside <OwnersSaving>');
  return saving;
}
