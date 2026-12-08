import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Chip } from '@/components/ui/Chip';
import { SectionCard } from '@/components/ui/SectionCard';
import { useSession } from '@/lib/auth/session';
import { canBuildContracts, CONTRACT_BUILDER_PATH } from '@/lib/sales/manager';
import type { ServiceKind } from '../../api';

/**
 * «در کدام قراردادها فروخته می‌شود»: the kinds of contract this service is in, always or optional.
 * They are set in the sales panel's contract builder, linked only for those who may open it.
 */
export function KindContracts({ kind }: { kind: ServiceKind }) {
  const { t } = useTranslation('supervisor');
  const builder = canBuildContracts(useSession());
  return (
    <SectionCard
      id="kind-contracts"
      variant="panel"
      title={t('manager.kinds.contracts.title')}
      end={
        builder ? (
          <Link
            to={CONTRACT_BUILDER_PATH}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-text hover:underline"
          >
            {t('manager.kinds.contracts.builder')}
          </Link>
        ) : undefined
      }
    >
      {kind.templates.length === 0 ? (
        <p className="m-0 text-small text-text-2">{t('manager.kinds.contracts.none')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {kind.templates.map((template) => (
            <li
              key={template.id ?? 'standard'}
              className="flex items-center gap-3 py-2.5 shadow-[inset_0_1px_0_var(--hair)]"
            >
              <span className="flex-1 font-semibold">{template.name}</span>
              <Chip tone={template.mode === 'fixed' ? 'primary' : 'neutral'} small>
                {t(`manager.kinds.contracts.${template.mode}`)}
              </Chip>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
