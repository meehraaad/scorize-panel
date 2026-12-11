import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { APPLICANT_KEY } from '@/lib/applicant/approval';
import { type GpaCourse, type NotifyTopic, ACADEMY_BASE, BASE } from './api';

/**
 * The mutations of `./api`, apart from its queries: the routes' page data imports those, so
 * this code stays out of the first load and comes with the pages that change something.
 */
/**
 * Registers for a webinar. Free: registered at once (`payment_id` null). Paid: an invoice to pay
 * on the payment page.
 */
export function useRegisterWebinar() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api<{ payment_id: number | null }>(`${BASE}/webinars/${String(id)}/register/`, {
        method: 'POST',
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: APPLICANT_KEY }),
  });
}

/** Saves the courses; the server computes the GPA (the method universities use, out of 4). */
export function useSaveGpa() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (courses: GpaCourse[]) =>
      api<{ result: number }>(`${BASE}/gpa/`, { method: 'PUT', body: { courses } }),
    onSuccess: () => client.invalidateQueries({ queryKey: [...APPLICANT_KEY, 'services'] }),
  });
}

export function useReviewPackage(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (text: string) =>
      api(`${BASE}/packages/${String(id)}/review/`, { method: 'POST', body: { text } }),
    onSuccess: () => client.invalidateQueries({ queryKey: [...APPLICANT_KEY, 'services'] }),
  });
}

/**
 * Buys a product into the cart (lang docs/academy.md). Covered by credit or free: owned at once
 * (`payment_id` null); else the payment to pay on the payment page.
 */
export function useBuyProduct() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      api<{ payment_id: number | null }>(`${ACADEMY_BASE}/products/${String(id)}/buy/`, {
        method: 'POST',
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: APPLICANT_KEY }),
  });
}

/** «خبرم کن»: asks to hear when a topic opens (`on`), or takes it back. */
export function useNotify(topic: NotifyTopic) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) =>
      api(`${ACADEMY_BASE}/notify/${topic}/`, { method: on ? 'POST' : 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: [...APPLICANT_KEY, 'academy'] }),
  });
}

/** A comment on a product; staff approve it before it shows (409 `too_many` with 3 waiting). */
export function useCommentOnProduct(id: number) {
  return useMutation({
    mutationFn: (text: string) =>
      api(`${ACADEMY_BASE}/products/${String(id)}/comments/`, { method: 'POST', body: { text } }),
  });
}
