import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

// Also covers features Django doesn't serve yet (src/lib/applicant/onServer.ts): switch them on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: Object.fromEntries(Object.keys(ON_SERVER).map((key) => [key, true])) };
});

const SARA = 1; // packages 1–2, events 31–33 (src/mocks/applicant.ts)

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('package and event pages', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('plays a lesson and takes a review', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    renderApp('/services/packages/1');
    await screen.findByRole('heading', { name: 'آمادگی تافل ۱۲۰', level: 1 });

    // Where the user left off: lesson 7, marked in the list.
    expect(screen.getByRole('link', { name: /ادامه از جلسه‌ی ۷/ })).toBeInTheDocument();
    const lessons = screen.getByRole('region', { name: 'محتوای دوره' });
    expect(within(lessons).getAllByRole('listitem')).toHaveLength(10);
    expect(within(lessons).getByRole('listitem', { current: 'step' })).toHaveTextContent(
      'Speaking Task 2',
    );
    expect(
      within(lessons).getByRole('link', { name: 'پخش Reading: Inference' }),
    ).toBeInTheDocument();

    const review = screen.getByRole('region', { name: 'نظر شما درباره‌ی این دوره' });
    expect(within(review).getByText('با ثبت نظر، ۵۰٬۰۰۰ تومان اعتبار بگیرید')).toBeInTheDocument();
    await user.click(within(review).getByRole('button', { name: 'ثبت نظر' }));
    expect(
      within(review).getByLabelText('این دوره چقدر به شما کمک کرد؟'),
    ).toHaveAccessibleDescription('چند کلمه بنویسید.');
    await user.type(
      within(review).getByLabelText('این دوره چقدر به شما کمک کرد؟'),
      'خیلی کمک کرد.',
    );
    await user.click(within(review).getByRole('button', { name: 'ثبت نظر' }));
    // Saved: the review shows in place of the form.
    expect(await within(review).findByText('خیلی کمک کرد.', { selector: 'p' })).toBeInTheDocument();
  });

  it('shows an upcoming webinar, its join button and invoice', async () => {
    loginAs(SARA);
    renderApp('/services/events/31');
    await screen.findByRole('heading', { name: 'اپلای کارشناسی ارشد کانادا ۲۰۲۷', level: 1 });
    expect(screen.getByText('وبینار · ثبت‌نام شده')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^ورود به وبینار ·/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'دانلود فیلم · بعد از برگزاری' })).toBeDisabled();
    expect(screen.getByRole('complementary', { name: 'فاکتور ثبت‌نام' })).toHaveTextContent(
      '۲۹۰٬۰۰۰ تومان',
    );
  });

  it('says so for something that is not the user’s', async () => {
    loginAs(SARA);
    renderApp('/services/packages/99');
    expect(await screen.findByText('این مورد پیدا نشد. شاید پیوند قدیمی است.')).toBeInTheDocument();
  });
});

describe('a product of the store', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows the course, more comments, and takes a comment for review', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    renderApp('/services/products/3');
    await screen.findByRole('heading', {
      name: 'کارگاه جامع نگارش انگیزه‌نامه و استادی‌پلن',
      level: 1,
    });
    expect(screen.getAllByRole('button', { name: 'خرید دوره' }).length).toBeGreaterThan(0);

    const comments = screen.getByRole('region', { name: 'دیدگاه‌ها' });
    expect(within(comments).getAllByText(/^کاربر /)).toHaveLength(4);
    await user.click(within(comments).getByRole('button', { name: 'دیدگاه‌های بیشتر' }));
    expect(await within(comments).findByText('کاربر ۶')).toBeInTheDocument();
    expect(within(comments).getAllByText(/^کاربر /)).toHaveLength(6);
    expect(within(comments).queryByRole('button', { name: 'دیدگاه‌های بیشتر' })).toBeNull();

    await user.type(within(comments).getByLabelText('دیدگاه شما'), 'عالی بود');
    await user.click(within(comments).getByRole('button', { name: 'ارسال دیدگاه' }));
    expect(
      await toasts().findByText('دیدگاهتان ثبت شد و پس از بررسی نمایش داده می‌شود.'),
    ).toBeInTheDocument();
    expect(within(comments).getByLabelText('دیدگاه شما')).toHaveValue('');
  });

  it('takes an owner into the course', async () => {
    loginAs(SARA);
    renderApp('/services/products/1');
    await screen.findByRole('heading', { name: 'آمادگی تافل ۱۲۰', level: 1 });
    expect(screen.getAllByRole('link', { name: /ورود به دوره/ })[0]).toHaveAttribute(
      'href',
      expect.stringMatching(/\/services\/packages\/1$/),
    );
  });

  it('opens over the academy on a phone and closes with its ×', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    renderApp('/services');
    const card = await screen.findByRole('link', {
      name: 'کارگاه جامع نگارش انگیزه‌نامه و استادی‌پلن',
    });
    await user.click(card);
    const sheet = await screen.findByRole('dialog', { name: 'جزئیات دوره' });
    expect(
      await within(sheet).findByRole('heading', {
        name: 'کارگاه جامع نگارش انگیزه‌نامه و استادی‌پلن',
        level: 1,
      }),
    ).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'بستن' }));
    expect(await screen.findByRole('heading', { name: 'آکادمی', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'جزئیات دوره' })).toBeNull();
  });
});
