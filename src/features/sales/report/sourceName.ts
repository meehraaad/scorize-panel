import type { TFunction } from 'i18next';
import type { SalesReport } from './api';

/**
 * The picked source's name: lang names it even when it brought no leads in this range (then it
 * isn't among `sources`). A code that names nothing is «unknown», never «all sources».
 */
export function sourceName(report: SalesReport, code: string, t: TFunction<'sales'>) {
  if (!code) return t('report.funnel.allSources');
  const info = report.funnel.start === 'lead' ? report.funnel.source_info : null;
  const name =
    (info?.code === code ? info.name : null) ??
    report.sources.find((row) => row.code === code)?.name;
  return name || t('report.funnel.unknownSourceName');
}
