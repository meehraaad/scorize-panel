import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { renderApp } from '@/test/renderApp';
import '@/test/server';
import { toasts } from '@/test/toasts';

const AMIR = 6; // superuser: holds the office's boxes, sees every box (src/mocks/financeCash.ts)

const loginAs = (id: number) => {
  localStorage.setItem('scorize.mock.session', String(id));
  // Maryam's popups aren't this page's subject.
  sessionStorage.setItem(`scorize.handovers.seen.${String(id)}`, '1');
  sessionStorage.setItem(`scorize.explanations.seen.${String(id)}`, '1');
};

describe('cash boxes («صندوق‌ها»)', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await i18n.changeLanguage('fa');
  });

  it('shows each currency, who holds what, the waiting handover and the history', async () => {
    loginAs(AMIR);
    renderApp('/finance/cash');
    expect(await screen.findByRole('heading', { name: 'صندوق‌ها', level: 1 })).toBeInTheDocument();
    const totals = screen.getByRole('list', { name: 'جمع نقد هر ارز' });
    expect(within(totals).getByText('دلار نقد، همهٔ صندوق‌ها')).toBeInTheDocument();
    expect(within(totals).getByText('یورو نقد، همهٔ صندوق‌ها')).toBeInTheDocument();
    expect(within(totals).getByText(/در راه، منتظر قبول/)).toBeInTheDocument();
    const holders = screen.getByRole('region', { name: 'چه کسی چه دارد' });
    expect(within(holders).getByText('مریم صادقی')).toBeInTheDocument();
    // Amir handed it, Maryam receives it: he may cancel, not accept.
    const waiting = screen.getByRole('region', { name: 'در راه' });
    expect(within(waiting).getByText('منتظر جواب مریم صادقی')).toBeInTheDocument();
    expect(within(waiting).getByText(/نرخ ثبت‌شده/)).toBeInTheDocument();
    expect(within(waiting).queryByRole('button', { name: 'گرفتم، قبول' })).toBeNull();
    expect(within(waiting).getByRole('button', { name: 'لغو تحویل' })).toBeInTheDocument();
    const history = screen.getByRole('region', { name: 'سابقهٔ تحویل‌ها' });
    expect(await within(history).findByText('تحویل شد')).toBeInTheDocument();
    expect(within(history).getByText('لغو شد')).toBeInTheDocument();
  });

  it('records a handover, never above what the box can still hand over', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/cash');
    await user.click(await screen.findByRole('button', { name: 'ثبت تحویل' }));
    const dialog = await screen.findByRole('dialog', { name: 'ثبت تحویل' });
    await user.selectOptions(within(dialog).getByLabelText('از صندوق'), 'صندوق دفتر، امیر عابدی');
    // $5,000 in the box, $2,000 already on its way to Maryam.
    expect(within(dialog).getByText(/در راه است/)).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText('به'), 'صندوق مریم، مریم صادقی');
    await user.type(within(dialog).getByLabelText('مبلغ'), '3500');
    expect(within(dialog).getByText(/بیشتر از موجودی صندوق است/)).toBeInTheDocument();
    // Grouped as typed.
    expect(within(dialog).getByLabelText('مبلغ')).toHaveValue('3,500');
    await user.clear(within(dialog).getByLabelText('مبلغ'));
    await user.type(within(dialog).getByLabelText('مبلغ'), '1000');
    await user.click(within(dialog).getByRole('button', { name: 'ثبت تحویل' }));
    expect(await toasts().findByText('ثبت شد. منتظر قبول مریم صادقی است.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getAllByText('منتظر جواب مریم صادقی')).toHaveLength(2);
    });
  });

  it('cancels a waiting handover', async () => {
    const user = userEvent.setup();
    loginAs(AMIR);
    renderApp('/finance/cash');
    await user.click(await screen.findByRole('button', { name: 'لغو تحویل' }));
    // It asks once more first.
    const confirm = screen.getByRole('group', { name: 'این تحویل لغو شود؟' });
    await user.click(within(confirm).getByRole('button', { name: 'لغو تحویل' }));
    expect(await toasts().findByText('تحویل لغو شد.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'در راه' })).toBeNull();
    });
  });
});
