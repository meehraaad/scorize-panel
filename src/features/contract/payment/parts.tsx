import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/Card';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useFormat } from '@/lib/i18n/useFormat';
import { toast } from '@/lib/toast';
import { type PaymentData, type PaymentItem } from '../api';
import { useRemoveItem } from '../mutations';
import { agreedOf, itemPrice, useItemNote, useMoney } from './money';

/**
 * A card that opens to show more: a header row (title, line under it, amount) and its body.
 * `plain`: no card, only hairlines above and below, its rows flush with the page (the invoice).
 */
export function Collapsible({
  title,
  summary,
  amount,
  big = false,
  plain = false,
  defaultOpen = false,
  children,
}: {
  title: ReactNode;
  summary?: ReactNode;
  amount: ReactNode;
  big?: boolean;
  plain?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();

  const inner = (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen(!open)}
        className={`flex min-h-14 w-full items-center gap-3 py-3.5 text-start ${plain ? '' : 'px-5 lg:px-[26px]'}`}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{title}</span>
          {summary && <span className="truncate text-[13px] text-text-2">{summary}</span>}
        </span>
        <b className={`whitespace-nowrap tabular-nums ${big ? 'text-[17px]' : ''}`}>{amount}</b>
        <Icon
          name="chevronDown"
          size={18}
          className={`flex-none text-text-2 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <div id={bodyId} hidden={!open}>
        {children}
      </div>
    </>
  );
  return plain ? (
    <div className="border-y border-hair [--row-x:0px]">{inner}</div>
  ) : (
    <Card className="overflow-hidden">{inner}</Card>
  );
}

/**
 * A row of a card: a label and its value, with the card's hairline above. Inside a plain
 * `Collapsible` (`--row-x: 0`) it sits flush with the page.
 */
export function Row({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`flex min-h-12 items-center justify-between gap-3 px-[var(--row-x,1.25rem)] py-3 text-sm shadow-[inset_0_1px_0_var(--hair)] lg:px-[var(--row-x,26px)] ${className}`}
    >
      {children}
    </div>
  );
}

/** The invoice's items, one per row, each with its discount and old price. */
export function ItemRows({ payment }: { payment: PaymentData }) {
  const { t } = useTranslation('contract');
  const f = useFormat();
  const money = useMoney(payment.currency);
  const noteOf = useItemNote();
  // A seller's agreed price: each line is its share of the agreed total, never "off" a list price.
  const agreed = agreedOf(payment);

  return (
    <ol className="m-0 list-none p-0">
      {payment.items.map((item, index) => {
        const price = agreed?.lines[index] ?? itemPrice(item);
        const note = noteOf(item);
        return (
          <li key={`${String(index)}-${item.label}`}>
            <Row className="items-start">
              <span className="flex min-w-0 flex-col">
                <span className="text-[15px]">{item.label}</span>
                {note && <span className="text-[13px] text-text-2">{note}</span>}
                {item.tax > 0 && (
                  <span className="text-[13px] text-text-2">{t('payment.buy.taxed')}</span>
                )}
              </span>
              <span className="flex items-center gap-1">
                <span className="flex flex-col items-end text-end">
                  <b className="whitespace-nowrap tabular-nums">{money(price)}</b>
                  {!agreed && price < item.price && (
                    <span className="text-xs whitespace-nowrap">
                      <span className="font-semibold text-primary-text">
                        {t('payment.buy.percentOff', {
                          percent: f.number(Math.round((1 - price / item.price) * 100)),
                        })}
                      </span>{' '}
                      <s className="text-text-2 tabular-nums">{f.number(item.price)}</s>
                    </span>
                  )}
                </span>
                {item.removable && item.id !== null && (
                  <RemoveItem payment={payment} item={item} id={item.id} />
                )}
              </span>
            </Row>
          </li>
        );
      })}
    </ol>
  );
}

/** Takes an item out of the cart (before the bank, when more than one is in it). */
function RemoveItem({
  payment,
  item,
  id,
}: {
  payment: PaymentData;
  item: PaymentItem;
  id: number;
}) {
  const { t } = useTranslation('contract');
  const remove = useRemoveItem();
  return (
    <button
      type="button"
      disabled={remove.isPending}
      aria-label={t('payment.cart.remove', { label: item.label })}
      onClick={() =>
        remove.mutate(
          { id: payment.id, item: id },
          {
            onSuccess: () => toast.success(t('payment.cart.removed', { label: item.label })),
            onError: () => toast.error(t('payment.cart.error')),
          },
        )
      }
      className="flex size-11 flex-none items-center justify-center rounded-full text-text-2"
    >
      <Icon name="trash" size={18} />
    </button>
  );
}

/** A page's main state, straight on the page's ground: an icon in a circle, its title and what it means. */
export function Hero({
  icon,
  tone,
  title,
  children,
}: {
  icon: IconName;
  tone: 'good' | 'warn' | 'danger' | 'info';
  title: string;
  children?: ReactNode;
}) {
  const TONES = {
    good: 'bg-good-tint text-good',
    warn: 'bg-warn-tint text-warn',
    danger: 'bg-danger-tint text-danger',
    info: 'bg-info-tint text-info',
  };
  return (
    <section className="flex flex-col items-center gap-3 py-4 text-center lg:py-6">
      <span
        aria-hidden="true"
        className={`flex size-16 items-center justify-center rounded-full ${TONES[tone]}`}
      >
        <Icon name={icon} size={28} />
      </span>
      <h1 className="m-0 text-title font-semibold">{title}</h1>
      {children}
    </section>
  );
}

/** Label and value pairs under a hairline (method, date, bank reference). */
export function Facts({ facts }: { facts: [string, ReactNode][] }) {
  return (
    <dl className="m-0 flex flex-col">
      {facts.map(([label, value]) => (
        <Row key={label}>
          <dt className="text-text-2">{label}</dt>
          <dd className="m-0 text-end font-medium">{value}</dd>
        </Row>
      ))}
    </dl>
  );
}

/**
 * The bottom action: on a phone a frosted bar across the screen's foot, over the page's own
 * ground (bg-auth's edge colour); in the flow on a wide screen.
 */
export function Dock({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 flex w-[calc(100%+2rem)] flex-col items-stretch gap-1 bg-auth-edge/75 px-4 pt-3 pb-[calc(var(--panel-bottom,0px)+1rem)] backdrop-blur-[16px] lg:static lg:mx-0 lg:w-full lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
      {children}
    </div>
  );
}
