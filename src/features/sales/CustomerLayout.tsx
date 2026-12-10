import { useSuspenseQuery } from '@tanstack/react-query';
import { Suspense, lazy, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useDisplayName } from '@/lib/i18n/useDisplayName';
import { Outlet, useNavigate } from 'react-router';
import { useSearchParams } from '@/lib/router/searchParams';
import { BackLink } from '@/components/ui/BackLink';
import { PageStack } from '@/components/ui/PageColumns';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { whenIdle } from '@/lib/whenIdle';
import { dialWithLinphone } from '@/lib/sales/dial';
import { openContactLog } from '@/lib/sales/contactDrafts';
import type { Channel } from '@/lib/sales/api';
import { customerQuery, type ProductCategory } from './api';
import { CustomerHead } from './components/CustomerHead';
import { CustomerSide } from './components/CustomerSide';
import { CustomerTabs } from './components/CustomerTabs';
import { OldCrmNotice } from './components/OldCrmNotice';
import { customerPath, salesPath, type LogIntent } from './paths';
import { useCustomerId } from './useCustomerId';

const INTENTS: readonly LogIntent[] = ['call', 'message', 'meeting'];
const CATEGORIES: readonly ProductCategory[] = ['consultation', 'writing', 'package', 'event'];
/** From here the shared column sits beside the page; below it, the header opens it in a sheet. */
const SIDE_QUERY = '(min-width: 1280px)';

// The dialogs (and the date picker they use) open on a click: their code is not part of the
// page's first load. It is fetched once the browser is idle, so a click still opens them at once.
const loadSellDialog = () => import('./components/SellDialog');
const SellDialog = lazy(() => loadSellDialog().then((module) => ({ default: module.SellDialog })));
const ContractChooser = lazy(() =>
  import('./components/ContractChooser').then((module) => ({ default: module.ContractChooser })),
);

/**
 * Frame of every customer page: the sales work area (header with the next step, the sub-tabs:
 * summary, contract and money, details, application file) beside the shared column (what the team
 * knows, and the notebook), and the product-sale dialog. Canvas "صفحه‌ی مشتری".
 * `?log=call|message|meeting` opens the contact log; `?sell=all|<category>` the product sale (on that tab);
 * `?contract=new` the choice of a contract to start (S71).
 */
export default function CustomerLayout() {
  const { t } = useTranslation('sales');
  const named = useDisplayName();
  const id = useCustomerId();
  const { data } = useSuspenseQuery(customerQuery(id));
  const [params, setParams] = useSearchParams();
  useDocumentTitle(data.name);
  useEffect(
    () =>
      whenIdle(() => {
        void loadSellDialog();
      }),
    [],
  );

  // Preserve old deep links, then remove their intent so back/forward cannot reopen a saved log.
  const intent = params.get('log');
  const channel = params.get('channel');
  const reservation = params.get('reservation');
  useEffect(() => {
    if (!INTENTS.includes(intent as LogIntent)) return;
    const messageChannel = channel === 'telegram' || channel === 'sms' ? channel : 'whatsapp';
    openContactLog(id, data.name, {
      channel: intent === 'message' ? messageChannel : intent === 'meeting' ? 'meeting' : 'call',
      reservation: Number(reservation) || undefined,
    });
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of ['log', 'channel', 'reservation']) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }, [intent, channel, reservation, id, data.name, setParams]);
  const sell = params.get('sell');
  const category = sell === 'all' ? 'all' : (CATEGORIES.find((value) => value === sell) ?? null);
  const choosing = params.get('contract') === 'new';
  const soldParam = Number(params.get('sold'));
  const sold = Number.isInteger(soldParam) && soldParam > 0 ? soldParam : null;
  const navigate = useNavigate();

  const update = (change: (current: URLSearchParams) => void) =>
    setParams(
      (current) => {
        change(current);
        return current;
      },
      { replace: true },
    );
  const openLog = (channel: Channel) => {
    openContactLog(id, data.name, { channel });
    if (channel === 'call') dialWithLinphone(data.phone);
  };
  const wide = useMediaQuery(SIDE_QUERY);
  const side = <CustomerSide customer={data} />;

  return (
    <PageStack>
      <BackLink to={salesPath('leads')}>{t('customer.back')}</BackLink>
      <OldCrmNotice />
      <div className="flex items-start gap-7">
        <div className="flex min-w-0 flex-1 flex-col gap-4 lg:gap-6">
          <CustomerHead
            customer={data}
            onLog={openLog}
            onSell={() => update((current) => current.set('sell', 'all'))}
            onContract={() => update((current) => current.set('contract', 'new'))}
            side={wide ? null : side}
          />
          <CustomerTabs customer={data} />
          {/* Tab data must not hold up the customer actions or the contact dialog. */}
          <Suspense fallback={<PageSkeleton kind="tab" />}>
            <Outlet />
          </Suspense>
        </div>
        {wide && (
          <aside
            aria-label={t('side.title')}
            className="sticky top-6 flex w-[min(380px,30%)] flex-none flex-col gap-4"
          >
            {side}
          </aside>
        )}
      </div>
      {/* Product sales remain local to the customer page. */}
      <Suspense fallback={null}>
        {(category || sold) && (
          <SellDialog
            customer={data}
            category={category}
            sold={sold}
            onClose={() => update((current) => current.delete('sell'))}
            // The same dialog turns to the handoff, on the same page (a new path would remount it).
            onSold={(payment) =>
              update((current) => {
                current.delete('sell');
                current.set('sold', String(payment));
              })
            }
            // Then the money tab, with the new payment selected and brought into view.
            onDone={() => {
              if (sold !== null)
                void navigate(`${customerPath(id)}/money?payment=${String(sold)}&focus=1`, {
                  replace: true,
                });
            }}
          />
        )}
        {choosing && (
          <ContractChooser
            customer={data.id}
            name={named(data.name)}
            onClose={() => update((current) => current.delete('contract'))}
          />
        )}
      </Suspense>
    </PageStack>
  );
}
