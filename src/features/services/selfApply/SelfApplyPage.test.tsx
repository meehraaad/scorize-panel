import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { selfApplyQuestions } from '@/mocks/selfApply';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: Object.fromEntries(Object.keys(ON_SERVER).map((key) => [key, true])) };
});

const SARA = 1; // has a contract: the buy is refused (src/mocks/selfApply.ts)
const MARYAM = 2; // no contract

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
};

describe('PhD mentorship landing', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows the program, its course and real admissions', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/services/self-apply');
    await screen.findByRole('heading', { name: 'اپلای و منتورشیپ دکترا', level: 1 });

    // The buy card beside the page: the price and both actions.
    const card = screen.getByRole('complementary', { name: 'خرید' });
    expect(card).toHaveTextContent('۳۰٬۰۰۰٬۰۰۰ تومان');
    expect(within(card).getByRole('button', { name: 'شروع اپلای' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: '۸۶ پذیرش دکترا، پیش از تو.' })).toBeInTheDocument();
    expect(screen.getByText('دکترای مهندسی برق · ۲۰۲۶')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'پخش ویدیوی روایت' })).toBeInTheDocument();

    // The second chapter's lessons go on from the first's.
    await user.click(screen.getByText('مکاتبه با استاد'));
    const lessons = screen.getByText('ساختار ایمیل اول به استاد').closest('ol');
    expect(lessons).toHaveAttribute('start', '5');
  });

  it('makes the contract and leads to its text', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/services/self-apply');
    const card = await screen.findByRole('complementary', { name: 'خرید' });
    await user.click(within(card).getByRole('button', { name: 'شروع اپلای' }));
    const sheet = await screen.findByRole('dialog', { name: 'اپلای و منتورشیپ دکترا' });
    await user.click(within(sheet).getByRole('button', { name: 'ساخت قرارداد و ادامه' }));
    const made = await screen.findByRole('dialog', { name: 'قراردادت آماده است' });
    expect(within(made).getByRole('link', { name: 'خواندن متن قرارداد' })).toHaveAttribute(
      'href',
      '/contract',
    );
  });

  it('says why a customer with a contract cannot buy it', async () => {
    const user = userEvent.setup();
    loginAs(SARA);
    renderApp('/services/self-apply');
    const card = await screen.findByRole('complementary', { name: 'خرید' });
    await user.click(within(card).getByRole('button', { name: 'شروع اپلای' }));
    const sheet = await screen.findByRole('dialog', { name: 'اپلای و منتورشیپ دکترا' });
    await user.click(within(sheet).getByRole('button', { name: 'ساخت قرارداد و ادامه' }));
    expect(
      await toasts().findByText(
        'تو الان یک قرارداد فعال یا در انتظار داری. از صفحه‌ی قرارداد ادامه بده.',
      ),
    ).toBeInTheDocument();
  });

  it('sends a question to sales', async () => {
    const user = userEvent.setup();
    loginAs(MARYAM);
    renderApp('/services/self-apply');
    const card = await screen.findByRole('complementary', { name: 'خرید' });
    await user.click(within(card).getByRole('button', { name: 'سؤال دارم' }));
    const dialog = await screen.findByRole('dialog', { name: 'سؤالت را بپرس' });
    await user.type(within(dialog).getByLabelText('سؤال تو'), 'برای آلمان هم هست؟');
    await user.click(within(dialog).getByRole('button', { name: 'فرستادن سؤال' }));
    expect(await screen.findByRole('dialog', { name: 'سؤالت رسید' })).toBeInTheDocument();
    expect(selfApplyQuestions).toEqual([{ user: MARYAM, text: 'برای آلمان هم هست؟' }]);
  });
});
