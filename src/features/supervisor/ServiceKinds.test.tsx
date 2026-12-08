import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { toasts } from '@/test/toasts';

// The page waits for Django's client services (src/lib/applicant/onServer.ts): switch them on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  return { ON_SERVER: { ...ON_SERVER, clientServices: true } };
});

const MARYAM = 2; // supervisor with can_assign_supervisor (src/mocks/handlers.ts)

describe('service settings', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('scorize.mock.session', String(MARYAM));
    await i18n.changeLanguage('fa');
  });

  it('lists the services and opens one by its address', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager/kinds?kind=visa');
    await screen.findByRole('heading', { name: 'تنظیم خدمت‌ها', level: 1 });
    const list = screen.getByRole('navigation', { name: 'خدمت‌ها' });
    const visaButton = within(list).getByRole('button', { name: /^ویزا/ });
    expect(visaButton).toHaveAttribute('aria-current', 'true');
    expect(visaButton).toHaveTextContent('تیم ویزا · به تفکیک کشور · ۲ مرحله');

    const visa = screen.getByRole('region', { name: 'ویزا' });
    expect(visa).toHaveTextContent('خدمت داخلی · تیم ویزا · ۴ خدمت باز');
    expect(visa).toHaveTextContent('نتیجه‌های ویزای همان کشور');
    // A built-in service keeps its country rule.
    const perCountry = within(visa).getByRole('switch', { name: /^به تفکیک کشور/ });
    expect(perCountry).toBeDisabled();
    expect(visa).toHaveTextContent('قفل است: خدمت داخلی است یا خدمت باز دارد.');
    expect(
      within(within(visa).getByRole('list', { name: 'مرحله‌های ویزا' })).getAllByRole('listitem'),
    ).toHaveLength(2);
    // A stage with open services stays, and says why.
    const remove = within(visa).getByRole('button', { name: 'حذف مدارک ویزا' });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAttribute('title', '۳ خدمت باز در این مرحله است');
    const contracts = within(visa).getByRole('region', { name: 'در کدام قراردادها فروخته می‌شود' });
    expect(contracts).toHaveTextContent('قرارداد ویزا');
    expect(contracts).toHaveTextContent('همیشه');
    expect(contracts).toHaveTextContent('اختیاری');

    await user.click(within(list).getByRole('button', { name: /^پذیرش/ }));
    expect(await screen.findByText(/پذیرش مرحله‌اش را از پرونده می‌خواند/)).toBeInTheDocument();
    await user.click(within(list).getByRole('button', { name: /^نگارش/ }));
    const writing = await screen.findByRole('region', { name: 'نگارش' });
    expect(writing).toHaveTextContent('نگارش سفارش نگارش است و مرحله ندارد.');
    expect(writing).toHaveTextContent('هنوز در هیچ قراردادی نیست.');
  });

  it('keeps every edit in one draft and saves it at once', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'PATCH' && request.url.includes('/service-types/'))
        void request
          .clone()
          .json()
          .then((body) => bodies.push(body));
    });
    renderApp('/executive/manager/kinds?kind=search');
    const search = await screen.findByRole('region', { name: 'سرچ' });
    const first = within(search).getByRole('textbox', { name: 'نام مرحله‌ی ۱' });
    await user.clear(first);
    await user.type(first, 'علاقه‌ها');
    await user.click(within(search).getByRole('switch', { name: /^در قرارداد تازه پیشنهاد شود/ }));
    expect(screen.getByText('۲ تغییر ذخیره نشده')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'لغو تغییرها' }));
    expect(screen.queryByText(/تغییر ذخیره نشده/)).toBeNull();
    expect(within(search).getByRole('textbox', { name: 'نام مرحله‌ی ۱' })).toHaveValue(
      'گرفتن علاقه‌ها',
    );

    // A new stage goes before the final ones.
    await user.click(within(search).getByRole('button', { name: 'افزودن مرحله' }));
    expect(within(search).getByRole('textbox', { name: 'نام مرحله‌ی ۳' })).toHaveValue(
      'مرحله‌ی تازه',
    );
    expect(within(search).getByRole('textbox', { name: 'نام مرحله‌ی ۴' })).toHaveValue(
      'تأیید مشتری',
    );
    await user.type(within(search).getByRole('textbox', { name: 'نام خدمت' }), ' اولیه');
    expect(screen.getByText('۲ تغییر ذخیره نشده')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(await toasts().findByText('«سرچ اولیه» ذخیره شد.')).toBeInTheDocument();
    expect(screen.queryByText(/تغییر ذخیره نشده/)).toBeNull();
    expect(
      within(screen.getByRole('list', { name: 'مرحله‌های سرچ اولیه' })).getAllByRole('listitem'),
    ).toHaveLength(4);
    // One PATCH carried the name and the stages.
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ name: 'سرچ اولیه' });
    expect(bodies[0]).toHaveProperty('stages.length', 4);
    server.events.removeAllListeners();
  });

  it('keeps the draft and says why when Django refuses it', async () => {
    const user = userEvent.setup();
    server.use(
      http.patch('*/manager/service-types/:id/', () =>
        HttpResponse.json({ code: 'stage_in_use' }, { status: 409 }),
      ),
    );
    renderApp('/executive/manager/kinds?kind=search');
    const search = await screen.findByRole('region', { name: 'سرچ' });
    await user.click(within(search).getByRole('button', { name: 'حذف گرفتن علاقه‌ها' }));
    expect(screen.getByText('۱ تغییر ذخیره نشده')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ذخیره' }));
    expect(
      await toasts().findByText(/هنوز خدمت باز دارد\. اول خدمت‌ها را به مرحله‌ی دیگری ببرید/),
    ).toBeInTheDocument();
    expect(screen.getByText('۱ تغییر ذخیره نشده')).toBeInTheDocument();
  });

  it('asks before leaving a service with unsaved edits', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager/kinds?kind=search');
    const search = await screen.findByRole('region', { name: 'سرچ' });
    await user.type(within(search).getByRole('textbox', { name: 'نام خدمت' }), '!');
    const list = screen.getByRole('navigation', { name: 'خدمت‌ها' });
    await user.click(within(list).getByRole('button', { name: /^ویزا/ }));
    const ask = await screen.findByRole('dialog', { name: 'تغییرهای «سرچ» ذخیره نشده‌اند' });
    await user.click(within(ask).getByRole('button', { name: 'ماندن و ذخیره' }));
    expect(screen.getByRole('region', { name: 'سرچ' })).toBeInTheDocument();
    expect(screen.getByText('۱ تغییر ذخیره نشده')).toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: /^ویزا/ }));
    await user.click(await screen.findByRole('button', { name: 'کنار گذاشتن تغییرها' }));
    expect(await screen.findByRole('region', { name: 'ویزا' })).toBeInTheDocument();
    expect(screen.queryByText(/تغییر ذخیره نشده/)).toBeNull();
  });

  it('makes a simple service from a starter and opens it', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager/kinds');
    await user.click(await screen.findByRole('button', { name: 'خدمت تازه' }));
    const dialog = await screen.findByRole('dialog', { name: 'خدمت تازه' });
    expect(within(dialog).getByRole('button', { name: 'ساختن خدمت' })).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox', { name: 'نام خدمت' }), 'ویزای کار');
    await user.click(within(dialog).getByRole('radio', { name: /^مثل ویزا/ }));
    await user.click(within(dialog).getByRole('button', { name: 'ساختن خدمت' }));
    expect(await toasts().findByText('خدمت «ویزای کار» ساخته شد.')).toBeInTheDocument();
    const made = await screen.findByRole('region', { name: 'ویزای کار' });
    expect(made).toHaveTextContent('خدمت ساده · تیم اجرا');
    expect(
      within(within(made).getByRole('list', { name: 'مرحله‌های ویزای کار' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(5);
    expect(made).toHaveTextContent('هنوز در هیچ قراردادی نیست.');
  });
});
