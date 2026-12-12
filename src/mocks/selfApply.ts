import { http, HttpResponse } from 'msw';
import type { SelfApplyPage } from '@/features/services/selfApply/api';
import { forbidden, storage } from './session';

/**
 * Django's PhD mentorship landing (lang `api/applicant/v1/self_apply.py`) and the online buy of its
 * kind (`api/applicant/v1/online.py`), for the tests. Sara has a contract: her buy is refused
 * (409 `has_contract`); anyone else's makes a contract to agree to. Each question is a new lead.
 */

const BASE = '/api/applicant/v1';
const SARA = 1;
const KIND = 41;

const CHAPTERS: SelfApplyPage['chapters'] = [
  {
    title: 'شناخت مسیر و برنامه‌ریزی',
    lessons: [
      'دکترا چیست و چه انتظاری از دانشجو می‌رود؟',
      'مدل‌های پذیرش، دکترای مستقیم و انواع فاند',
      'ارزیابی پرونده و شانس پذیرش',
      'زمان شروع و برنامه‌ریزی برای چند موقعیت',
    ],
  },
  {
    title: 'مکاتبه با استاد',
    lessons: [
      'ساختار ایمیل اول به استاد',
      'شخصی‌سازی ایمیل و استفاده از ابزارها',
      'پیگیری ایمیل و تحلیل پاسخ استاد',
    ],
  },
];

export const selfApplyPage = (): SelfApplyPage => ({
  kind: {
    id: KIND,
    name: 'اپلای خودم',
    price: 30_000_000,
    currency: 'IRT',
    instalments: [30_000_000],
  },
  chapters: CHAPTERS,
  admissions: 86,
  letters: [
    {
      id: 1,
      university: 'TU Munich',
      field: 'مهندسی برق',
      year: 2026,
      picture: '/media/admission_sample/tum.jpg',
    },
    {
      id: 2,
      university: 'University of Toronto',
      field: null,
      year: 2025,
      picture: '/media/admission_sample/toronto.jpg',
    },
  ],
  story: { name: 'نگار', video: '/media/sop_opinion/negar.mp4', poster: null },
});

/** The questions sent, newest last (the tests read them). */
export const selfApplyQuestions: { user: number; text: string }[] = [];

export function resetSelfApplyMocks() {
  selfApplyQuestions.length = 0;
}

export const selfApplyHandlers = [
  http.get(`${BASE}/self-apply/`, () =>
    storage.get() ? HttpResponse.json(selfApplyPage()) : forbidden(),
  ),
  http.post(`${BASE}/self-apply/questions/`, async ({ request }) => {
    const user = storage.get();
    if (!user) return forbidden();
    const { text } = (await request.json()) as { text?: string };
    if (!text?.trim())
      return HttpResponse.json({ text: ['This field may not be blank.'] }, { status: 400 });
    selfApplyQuestions.push({ user, text: text.trim() });
    return new HttpResponse(null, { status: 201 });
  }),
  http.post(`${BASE}/contracts/online/:id/buy/`, ({ params }) => {
    const user = storage.get();
    if (!user) return forbidden();
    if (Number(params.id) !== KIND)
      return HttpResponse.json({ detail: 'Not found.' }, { status: 404 });
    if (user === SARA)
      return HttpResponse.json(
        { detail: 'You already have a pending or active contract.', code: 'has_contract' },
        { status: 409 },
      );
    return HttpResponse.json({ contract: 900, payment_id: 950, version: 1 }, { status: 201 });
  }),
];
