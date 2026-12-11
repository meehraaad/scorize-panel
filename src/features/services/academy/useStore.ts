import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { firstCalendarQuery } from '@/lib/applicant/booking';
import { ON_SERVER } from '@/lib/applicant/onServer';
import { writingOffersQuery } from '@/lib/applicant/writingOffers';
import { weekStart } from '@/lib/calendar';
import { useCalendar } from '@/lib/i18n/useCalendar';
import { toast } from '@/lib/toast';
import { academyQuery, servicesQuery, type AcademyEvent, type AcademyProduct } from '../api';
import { useBuyProduct, useRegisterWebinar } from '../mutations';

/**
 * Everything the store shows, read once: products, events and credit (academy), the GPA and
 * bought things (services), writing offers (none when the contract has writing), and the
 * consultations one can book (a plain read: a slow calendar never holds the store up).
 */
export function useStore() {
  const { data: academy } = useSuspenseQuery(academyQuery);
  const { data: services } = useSuspenseQuery(servicesQuery);
  const { data: writing } = useSuspenseQuery(writingOffersQuery);
  const cal = useCalendar();
  const calendar = useQuery({
    ...firstCalendarQuery(weekStart(cal.kind)),
    enabled: ON_SERVER.bookingCalendar,
  });
  const consults = calendar.data?.types ?? [];
  const offers = writing.included ? [] : writing.offers;
  const paid = academy.products.filter((product) => product.price > 0);
  const free = academy.products.filter((product) => product.price === 0);
  return {
    academy,
    services,
    consults,
    offers,
    paid,
    free,
    /** The one to feature: the best-selling course not bought yet. */
    bestseller: paid.find((product) => product.bestseller && !product.owned) ?? null,
    /** The next event to sign up for. */
    event: academy.events.find((event) => !event.registered) ?? null,
    writingFrom: offers.length ? Math.min(...offers.map((offer) => offer.price)) : null,
    /** «۳۰ یا ۶۰»: the lengths one can book, shortest first. */
    minutes: [...new Set(consults.map((type) => type.minutes))].sort((a, b) => a - b),
  };
}

/** Buys a product: free or paid by credit, it opens; else on to the payment page. */
export function useBuy() {
  const { t } = useTranslation('services');
  const navigate = useNavigate();
  const buy = useBuyProduct();
  return {
    pending: buy.isPending ? buy.variables : null,
    buy: (product: AcademyProduct) =>
      buy.mutate(product.id, {
        onError: () => toast.error(t('store.buyError')),
        onSuccess: ({ payment_id }) => {
          if (payment_id !== null) void navigate(`/payments/${String(payment_id)}`);
          else {
            toast.success(t('store.bought', { title: product.title }));
            void navigate(`/services/packages/${String(product.id)}`);
          }
        },
      }),
  };
}

/** Signs up for an event: free at once, paid on to the payment page. */
export function useSignUp() {
  const { t } = useTranslation('services');
  const navigate = useNavigate();
  const register = useRegisterWebinar();
  return {
    pending: register.isPending ? register.variables : null,
    signUp: (event: AcademyEvent) =>
      register.mutate(event.id, {
        onError: () => toast.error(t('webinar.error')),
        onSuccess: ({ payment_id }) => {
          if (payment_id !== null) void navigate(`/payments/${String(payment_id)}`);
          else toast.success(t('store.events.done'));
        },
      }),
  };
}
