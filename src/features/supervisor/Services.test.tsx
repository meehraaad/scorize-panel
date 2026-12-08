import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/lib/i18n';
import { toLatinDigits } from '@/lib/text';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

// The services page waits for Django (src/lib/applicant/onServer.ts): switch it on.
vi.mock('@/lib/applicant/onServer', async (original) => {
  const { ON_SERVER } = await original<{ ON_SERVER: Record<string, boolean> }>();
  // The old new-cases page (the contracts page's fallback) is what these tests read.
  return { ON_SERVER: { ...ON_SERVER, clientServices: true, contractsPage: false } };
});

const MARYAM = 2; // supervisor with can_assign_supervisor (src/mocks/handlers.ts)
// Her case's customer page in the executive panel (the mock serves it under the case's id).
const SARA = '/executive/customers/1240';

describe('client services (SVC2)', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('scorize.mock.session', String(MARYAM));
    await i18n.changeLanguage('fa');
  });

  it('lists the case services and hands the visa to the visa team', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/reports`);
    const card = await screen.findByRole('region', { name: 'خدمت‌ها' });
    const rows = within(card).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('پذیرش · کانادا'),
      expect.stringContaining('پذیرش · آلمان'),
      expect.stringContaining('ویزا · کانادا'),
      expect.stringContaining('ویزا · آلمان'),
    ]);
    expect(rows[0]).toHaveTextContent('مریم کاظمی');
    expect(rows[2]).toHaveTextContent('بی‌مسئول');

    await user.click(within(card).getByRole('button', { name: 'تعیین مسئول ویزا · کانادا' }));
    const dialog = await screen.findByRole('dialog', { name: 'مسئول ویزا · کانادا' });
    const select = await within(dialog).findByRole('combobox', { name: 'مسئول' });
    // The visa team's person for Canada is suggested; the admission-only staff aren't offered.
    expect(select).toHaveDisplayValue(/نگار صادقی/);
    expect(within(select).queryByRole('option', { name: /علی نوری/ })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'سپردن ویزا · کانادا' }));

    expect(await toasts().findByText('ویزا · کانادا به نگار صادقی سپرده شد.')).toBeInTheDocument();
    const updated = await screen.findByRole('region', { name: 'خدمت‌ها' });
    expect(await within(updated).findByText('نگار صادقی')).toBeInTheDocument();
  });

  it('lists the open services nobody owns on the new-cases page', async () => {
    renderApp('/executive/manager');
    const card = await screen.findByRole('region', { name: 'خدمت‌های بی‌مسئول' });
    expect(within(card).getAllByRole('link', { name: 'سارا محمدی' })).toHaveLength(2);
    expect(within(card).getByText('ویزا · آلمان')).toBeInTheDocument();
  });

  it('opens a tab per service with its owner, stages and tool (SVC9)', async () => {
    renderApp(`${SARA}/desk/124050`);

    const tab = await screen.findByRole('region', { name: 'ویزا · کانادا' });
    expect(within(tab).getByText('بی‌مسئول')).toBeInTheDocument();
    expect(within(tab).getByRole('button', { name: 'گفتگوی این خدمت' })).toBeInTheDocument();
    const stages = within(tab).getByRole('list', { name: 'مرحله‌ها' });
    expect(within(stages).getAllByRole('listitem')[0]).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('region', { name: 'نتیجه‌های ویزا' })).toBeInTheDocument();
  });

  it('an admission tab lists its country’s applications and adds one for that country', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/desk/124001`);
    const tool = await screen.findByRole('region', { name: 'اپلای‌های آلمان' });
    const before = within(tool).getAllByRole('row').length;
    await user.click(within(tool).getByRole('button', { name: 'افزودن اپلای' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('دانشگاه'), 'TU Berlin');
    await user.type(within(dialog).getByLabelText('رشته'), 'Physics');
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی تغییرات' }));
    await waitFor(() => expect(within(tool).getAllByRole('row')).toHaveLength(before + 1));
    expect(within(tool).getAllByText('TU Berlin').length).toBeGreaterThan(0);
  });

  it('chooses an owner right on the new-cases page', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager');
    const card = await screen.findByRole('region', { name: 'خدمت‌های بی‌مسئول' });
    await user.click(
      within(card).getByRole('button', { name: 'انتخاب مسئول ویزا · آلمان برای سارا محمدی' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'مسئول ویزا · آلمان' });
    await within(dialog).findByRole('combobox', { name: 'مسئول' });
    await user.click(within(dialog).getByRole('button', { name: 'سپردن ویزا · آلمان' }));
    expect(await toasts().findByText(/^ویزا · آلمان به .+ سپرده شد\.$/)).toBeInTheDocument();
    await waitFor(() => expect(within(card).queryByText('ویزا · آلمان')).not.toBeInTheDocument());
  });

  it('moves a visa service to another stage and shows its visa results (SVC4)', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/reports`);
    const card = await screen.findByRole('region', { name: 'خدمت‌ها' });
    expect(within(card).getAllByText('مدارک ویزا')).toHaveLength(2);
    await user.click(within(card).getByRole('button', { name: 'مرحله‌ی ویزا · آلمان' }));
    const dialog = await screen.findByRole('dialog', { name: 'مرحله‌ی ویزا · آلمان' });
    expect(await within(dialog).findByText('ویزای تحصیلی')).toBeInTheDocument();
    expect(within(dialog).getByText('در حال گرفتن نوبت')).toBeInTheDocument();
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: 'مرحله' }),
      'گرفتن نوبت سفارت',
    );
    await user.click(within(dialog).getByRole('button', { name: 'ذخیره‌ی مرحله‌ی ویزا · آلمان' }));
    expect(await toasts().findByText('ویزا · آلمان: گرفتن نوبت سفارت')).toBeInTheDocument();
    const updated = await screen.findByRole('region', { name: 'خدمت‌ها' });
    await waitFor(() => {
      const row = within(updated)
        .getAllByRole('listitem')
        .find((item) => item.textContent.includes('ویزا · آلمان'));
      expect(row).toHaveTextContent('گرفتن نوبت سفارت');
    });
  });

  it('lists the services the supervisor owns, unread first (SVC4)', async () => {
    renderApp('/executive/services');
    const list = await screen.findByRole('region', { name: 'خدمت‌هایی که مسئولشان هستید' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('سارا محمدی');
    expect(rows[0]).toHaveTextContent('پذیرش · کانادا');
    expect(within(list).queryByText(/ویزا/)).toBeNull();
  });

  it('shows each domain on the map, rolls the totals up and adds a person to one', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager/scopes');
    const map = await screen.findByRole('region', { name: 'نقشه‌ی دامنه‌ها' });
    // Sara's visas: open, nobody owns them, and nobody covers the domain yet.
    const visa = within(map).getByRole('button', {
      name: /^ویزا · کانادا: ۱ خدمت باز، ۱ بی‌مسئول، ۰ نفر$/,
    });
    // The «همه‌ی …» row and column add up the cells under them.
    const canada = within(map).getByRole('button', { name: /^همه‌ی خدمت‌ها · کانادا: / });
    const everything = within(map).getByRole('button', {
      name: /^همه‌ی خدمت‌ها در همه‌ی کشورها: /,
    });
    const openOf = (cell: HTMLElement) =>
      Number(
        toLatinDigits(/: (\S+) خدمت باز/.exec(cell.getAttribute('aria-label') ?? '')?.[1] ?? ''),
      );
    expect(openOf(canada)).toBeGreaterThanOrEqual(1);
    expect(openOf(everything)).toBeGreaterThanOrEqual(openOf(canada));
    // Search is one per case: it has no cell in a country.
    expect(within(map).queryByRole('button', { name: /^سرچ · کانادا/ })).toBeNull();
    expect(within(map).getByRole('button', { name: /^سرچ · همه‌ی کشورها: / })).toBeInTheDocument();

    await user.click(visa);
    expect(visa).toHaveAttribute('aria-pressed', 'true');
    const domain = screen.getByRole('region', { name: 'ویزا · کانادا' });
    expect(within(domain).getByText('هنوز کسی در این دامنه نیست.')).toBeInTheDocument();
    expect(
      within(domain).getByText(/کار ۱ خدمت بی‌مسئول به مدیر اجرایی می‌رسد/),
    ).toBeInTheDocument();
    await user.selectOptions(
      within(domain).getByRole('combobox', { name: 'افزودن به این دامنه' }),
      '21',
    );
    await user.click(within(domain).getByRole('button', { name: 'افزودن' }));
    expect(await toasts().findByText('نگار صادقی به ویزا · کانادا اضافه شد.')).toBeInTheDocument();
    expect(await within(domain).findByText('نگار صادقی')).toBeInTheDocument();
    expect(
      within(map).getByRole('button', { name: /^ویزا · کانادا: .*، ۱ نفر$/ }),
    ).toBeInTheDocument();
  });

  it('opens the differences, adds a wider domain until none are left, and leads it (SVC5)', async () => {
    const user = userEvent.setup();
    renderApp('/executive/manager/scopes');
    const status = await screen.findByRole('region', { name: 'دسترسی با دامنه‌ها هنوز خاموش است' });
    const toggle = within(status).getByRole('button', { name: '۱ اختلاف با قاعده‌ی امروز' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(status).queryByRole('link', { name: 'رضا احمدی' })).toBeNull();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(status).getByRole('link', { name: 'رضا احمدی' })).toBeInTheDocument();
    expect(within(status).getByText('امروز می‌بیند، با دامنه‌ها نه')).toBeInTheDocument();

    // Every service in Italy, from the «همه‌ی خدمت‌ها» column.
    const map = screen.getByRole('region', { name: 'نقشه‌ی دامنه‌ها' });
    await user.click(within(map).getByRole('button', { name: /^همه‌ی خدمت‌ها · ایتالیا: / }));
    const domain = screen.getByRole('region', { name: 'همه‌ی خدمت‌ها · ایتالیا' });
    await user.selectOptions(
      within(domain).getByRole('combobox', { name: 'افزودن به این دامنه' }),
      '11',
    );
    await user.click(within(domain).getByRole('button', { name: 'افزودن' }));
    expect(
      await toasts().findByText('علی نوری به همه‌ی خدمت‌ها · ایتالیا اضافه شد.'),
    ).toBeInTheDocument();
    expect(await within(status).findByText('بدون اختلاف با قاعده‌ی امروز')).toBeInTheDocument();

    // A domain lead («سرپرست دامنه») also chooses the owners of its services.
    const lead = within(domain).getByRole('checkbox', { name: 'سرپرست دامنه' });
    await user.click(lead);
    expect(
      await toasts().findByText('علی نوری سرپرست همه‌ی خدمت‌ها · ایتالیا شد.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(lead).toBeChecked());

    // Each person's domains are chips that open the domain; a lead's has a star.
    const people = screen.getByRole('region', { name: 'هر نفر و دامنه‌هایش' });
    const ali = within(people)
      .getAllByRole('listitem')
      .find((row) => row.textContent.includes('علی نوری'));
    if (!ali) throw new Error('علی نوری is not listed');
    await user.click(within(map).getByRole('button', { name: /^ویزا · کانادا: / }));
    expect(screen.queryByRole('region', { name: 'همه‌ی خدمت‌ها · ایتالیا' })).toBeNull();
    await user.click(within(ali).getByRole('button', { name: '★ همه‌ی خدمت‌ها · ایتالیا' }));
    const again = screen.getByRole('region', { name: 'همه‌ی خدمت‌ها · ایتالیا' });

    const remove = 'برداشتن علی نوری از همه‌ی خدمت‌ها · ایتالیا';
    await user.click(within(again).getByRole('button', { name: remove }));
    // It asks once before removing.
    await user.click(within(again).getByRole('button', { name: `${remove}: بله، حذف` }));
    expect(await within(again).findByText('هنوز کسی در این دامنه نیست.')).toBeInTheDocument();
    expect(await within(ali).findByText('دامنه‌ای ندارد')).toBeInTheDocument();
  });

  it('shows how each team and owner answers, by period, and filters by team', async () => {
    const user = userEvent.setup();
    const router = renderApp('/executive/manager/services');
    const summary = await screen.findByRole('region', { name: 'خلاصه' });
    expect(summary).toHaveTextContent('۴۳');
    expect(summary).toHaveTextContent('۳ بی‌مسئول');
    expect(summary).toHaveTextContent('۸۲ پیام پاسخ گرفت');

    const owners = screen.getByRole('region', { name: 'هر مسئول' });
    const [first, ...rest] = within(owners).getAllByRole('row').slice(1);
    if (!first) throw new Error('no owners');
    // Most waiting first; the unowned row is marked and links to choosing an owner.
    expect(first).toHaveTextContent('نگار صادقی');
    expect(first).toHaveTextContent('۱٫۶ ساعت');
    const nobody = within(owners).getByRole('rowheader', { name: /هنوز به کسی سپرده نشده/ });
    expect(rest.length).toBe(4);
    expect(
      within(nobody.closest('tr') as HTMLElement).getByRole('link', { name: 'انتخاب مسئول' }),
    ).toHaveAttribute('href', '/executive/manager?lane=unowned');
    expect(within(first).getByRole('link', { name: 'بارش در تیم' })).toHaveAttribute(
      'href',
      '/executive/manager/team?focus=21',
    );

    // A team card narrows the owners to that team, in the address.
    const teams = screen.getByRole('region', { name: 'تیم‌ها' });
    await user.click(within(teams).getByRole('button', { name: /اجرا/ }));
    expect(router.state.location.search).toBe('?team=executive');
    const executive = await screen.findByRole('region', { name: 'هر مسئول · اجرا' });
    expect(
      within(executive)
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.textContent),
    ).toEqual([expect.stringContaining('علی نوری'), expect.stringContaining('مریم کاظمی')]);

    // The period is in the address too: 14 answers a month are 3 a week.
    await user.click(screen.getByRole('button', { name: 'هفته' }));
    expect(router.state.location.search).toContain('period=week');
    const narrowed = screen.getByRole('region', { name: 'هر مسئول · اجرا' });
    await waitFor(() => expect(within(narrowed).getAllByRole('row')[2]).toHaveTextContent('۹'));
  });

  it('shows the admission stage, read from the case, without a stage button (SVC6)', async () => {
    renderApp(`${SARA}/reports`);
    const card = await screen.findByRole('region', { name: 'خدمت‌ها' });
    expect(within(card).getAllByText('اپلای')).toHaveLength(2);
    expect(within(card).queryByRole('button', { name: 'مرحله‌ی پذیرش · کانادا' })).toBeNull();
  });

  it('records a visa result and the visa service moves on', async () => {
    const user = userEvent.setup();
    renderApp(`${SARA}/reports`);
    const card = await screen.findByRole('region', { name: 'خدمت‌ها' });
    await user.click(within(card).getByRole('button', { name: 'مرحله‌ی ویزا · کانادا' }));
    const dialog = await screen.findByRole('dialog', { name: 'مرحله‌ی ویزا · کانادا' });
    await user.click(await within(dialog).findByRole('button', { name: 'ثبت نتیجه‌ی ویزا' }));
    const form = within(dialog).getByRole('region', { name: 'نتیجه‌ی تازه‌ی ویزا' });
    // An embassy session needs its date and proof: the form says so before sending.
    await user.selectOptions(
      within(form).getByRole('combobox', { name: 'وضعیت' }),
      'منتظر جلسه‌ی سفارت',
    );
    await user.click(within(form).getByRole('button', { name: 'ثبت نتیجه' }));
    expect(within(form).getByText('تاریخ نوبت را وارد کنید.')).toBeInTheDocument();
    expect(within(form).getByText('مدرک نوبت را آپلود کنید.')).toBeInTheDocument();

    await user.selectOptions(
      within(form).getByRole('combobox', { name: 'وضعیت' }),
      'در حال گرفتن نوبت',
    );
    await user.selectOptions(within(form).getByRole('combobox', { name: 'سفارت در' }), 'ایتالیا');
    await user.click(within(form).getByRole('button', { name: 'ثبت نتیجه' }));
    expect(await toasts().findByText('نتیجه‌ی ویزا ثبت شد: در حال گرفتن نوبت')).toBeInTheDocument();
    expect(await within(dialog).findByText('سفارت: ایتالیا')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'انصراف' }));
    const updated = await screen.findByRole('region', { name: 'خدمت‌ها' });
    await waitFor(() => {
      const row = within(updated)
        .getAllByRole('listitem')
        .find((item) => item.textContent.includes('ویزا · کانادا'));
      expect(row).toHaveTextContent('گرفتن نوبت سفارت');
    });
  });
});
