import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ChartTip } from './ChartTip';
import { BranchChart } from './funnel/BranchChart';
import { FlowChart } from './funnel/FlowChart';
import { linearLayout } from './funnel/geometry';
import { MarkedColumns } from './MarkedColumns';
import { Meter } from './Meter';
import { Ring } from './Ring';
import { Sparkline } from './Sparkline';
import { StackedColumns } from './StackedColumns';

describe('ChartTip', () => {
  it('explains its part on hover and on a tap, and closes on Escape', async () => {
    const user = userEvent.setup();
    render(
      <ChartTip tip={{ title: '۳ آذر', lines: ['۲ قرارداد'], note: 'روز کاری' }}>
        <span>bar</span>
      </ChartTip>,
    );
    expect(screen.queryByRole('tooltip')).toBeNull();
    await user.hover(screen.getByText('bar'));
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent('۳ آذر');
    expect(tip).toHaveTextContent('۲ قرارداد');
    expect(tip).toHaveTextContent('روز کاری');
    await user.unhover(screen.getByText('bar'));
    expect(screen.queryByRole('tooltip')).toBeNull();
    await user.click(screen.getByText('bar'));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});

describe('small charts', () => {
  it('StackedColumns: one image, one column per entry, each explained', async () => {
    const user = userEvent.setup();
    render(
      <StackedColumns
        label="مشاوره‌ها در روز"
        columns={[
          { key: 'a', tip: { title: 'روز ۱' }, bottom: 2, top: 1 },
          { key: 'b', tip: { title: 'روز ۲' }, bottom: 0, top: 4 },
        ]}
      />,
    );
    const chart = screen.getByRole('img', { name: 'مشاوره‌ها در روز' });
    expect(chart.children).toHaveLength(2 + 2); // two hairlines, two columns
    await user.hover(chart.children[3] as HTMLElement);
    expect(screen.getByRole('tooltip')).toHaveTextContent('روز ۲');
  });

  it('MarkedColumns: a marker only where one is given', () => {
    render(
      <MarkedColumns
        label="قراردادها"
        columns={[
          { key: 'a', tip: { title: 'روز ۱' }, value: 3, marker: '۲' },
          { key: 'b', tip: { title: 'روز ۲' }, value: 1 },
          { key: 'c', tip: { title: 'روز ۳' }, value: 0, marker: undefined },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: 'قراردادها' })).toHaveTextContent(/^۲$/);
  });

  it('Meter: the share as a width, kept within 0–100%', () => {
    const { container } = render(
      <>
        <Meter share={0.42} tone="series-1" />
        <Meter share={1.7} tone="neutral" thick />
        <Meter share={-1} tone="series-2" />
      </>,
    );
    const fills = [...container.querySelectorAll<HTMLElement>('span > span')];
    expect(fills.map((fill) => fill.style.width)).toEqual(['42%', '100%', '0%']);
  });

  it('Ring: its label, its text inside, and no arc at zero', () => {
    const { container, rerender } = render(
      <Ring share={0.3} label="۳۰٪ وصول شد" tip={{ title: 'وصول' }} color="var(--primary)">
        <b>۳۰٪</b>
      </Ring>,
    );
    expect(screen.getByRole('img', { name: '۳۰٪ وصول شد' })).toBeInTheDocument();
    expect(screen.getByText('۳۰٪')).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(2);
    expect(container.querySelectorAll('circle')[1]).toHaveAttribute('stroke', 'var(--primary)');
    rerender(
      <Ring share={0} label="هیچ" tip={{ title: 'وصول' }}>
        <b>۰٪</b>
      </Ring>,
    );
    expect(container.querySelectorAll('circle')).toHaveLength(1);
  });

  it('Sparkline: the first value at the start side in either direction', () => {
    const { container, rerender } = render(
      <Sparkline values={[0, 10]} tips={[{ title: 'a' }, { title: 'b' }]} label="فروش" rtl />,
    );
    expect(screen.getByRole('img', { name: 'فروش' })).toBeInTheDocument();
    expect(container.querySelectorAll('path')[1]).toHaveAttribute('d', 'M1000,92 L0,10');
    rerender(
      <Sparkline
        values={[0, 10]}
        tips={[{ title: 'a' }, { title: 'b' }]}
        label="فروش"
        rtl={false}
      />,
    );
    expect(container.querySelectorAll('path')[1]).toHaveAttribute('d', 'M0,92 L1000,10');
  });
});

describe('funnel charts', () => {
  it('FlowChart: labels, pills, drops and the explanation of a band', async () => {
    const user = userEvent.setup();
    render(
      <FlowChart
        layout={linearLayout([10, 4, 1])}
        rtl
        label="از ۱۰ به ۱"
        columns={[
          [{ key: 'a', name: 'شروع', value: '۱۰', tip: { title: 'شروع' } }],
          [{ key: 'b', name: 'میانه', value: '۴', tip: { title: 'میانه' } }],
          [{ key: 'c', name: 'پایان', value: '۱', final: true, tip: { title: 'پایان' } }],
        ]}
        steps={[{ title: 'شروع' }, { title: 'میانه' }, { title: 'پایان' }]}
        bands={[{ title: 'از شروع به میانه' }, { title: 'از میانه به پایان' }]}
        pill={(pill) => `${String(Math.round(pill.share * 100))}٪`}
        drop={(drop) => `${String(drop.lost)} رفتند`}
      />,
    );
    expect(screen.getByRole('img', { name: 'از ۱۰ به ۱' })).toBeInTheDocument();
    expect(screen.getByText('۱۰')).toBeInTheDocument();
    expect(screen.getByText('40٪')).toBeInTheDocument();
    expect(screen.getByText('25٪')).toBeInTheDocument();
    expect(screen.getByText('6 رفتند')).toBeInTheDocument();
    expect(screen.getByText('3 رفتند')).toBeInTheDocument();
    // The end's number in the end's colour.
    expect(screen.getByText('۱')).toHaveStyle({ color: 'var(--funnel-gold)' });
    // Bands are reachable with the keyboard; each says what it explains.
    await user.tab(); // the first stage's label
    await user.tab();
    await user.tab();
    await user.tab(); // the first band
    expect(screen.getByRole('tooltip')).toHaveTextContent('از شروع به میانه');
  });

  it('BranchChart: a total, its branches side by side and a pill per branch', () => {
    render(
      <BranchChart
        branches={[
          { value: 6, end: 3 },
          { value: 4, end: 1 },
        ]}
        rtl
        label="همه"
        columns={[
          [{ key: 'all', name: 'همه', value: '۱۰', tip: { title: 'همه' } }],
          [
            { key: 'x', name: 'یک', value: '۶', series: 0, tip: { title: 'یک' } },
            { key: 'y', name: 'دو', value: '۴', series: 1, tip: { title: 'دو' } },
          ],
          [
            { key: 'x', name: 'پایان', value: '۳', final: true, series: 0, tip: { title: 'x' } },
            { key: 'y', name: 'پایان', value: '۱', final: true, series: 1, tip: { title: 'y' } },
          ],
        ]}
        steps={[{ title: 'همه' }, { title: 'شاخه‌ها' }, { title: 'پایان' }]}
        bands={[{ title: 'شاخه‌ها' }, { title: 'پایان' }]}
        pill={(pill) => `${String(pill.branch)}:${String(Math.round(pill.share * 100))}`}
        drop={(drop) => `${String(drop.lost)} رفتند`}
      />,
    );
    expect(screen.getByText('0:50')).toBeInTheDocument();
    expect(screen.getByText('1:25')).toBeInTheDocument();
    expect(screen.getByText('6 رفتند')).toBeInTheDocument();
    expect(screen.getAllByText('پایان')).toHaveLength(2);
  });
});
