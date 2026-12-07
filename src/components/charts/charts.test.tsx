import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ChartTip } from './ChartTip';
import { Delta } from './Delta';
import { BranchChart } from './funnel/BranchChart';
import { FlowChart } from './funnel/FlowChart';
import { linearLayout } from './funnel/geometry';
import { Histogram } from './Histogram';
import { MarkedColumns } from './MarkedColumns';
import { Meter } from './Meter';
import { Ribbons } from './Ribbons';
import { Ring } from './Ring';
import { Sparkline } from './Sparkline';
import { StackBar } from './StackBar';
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

describe('Sparkline days (review P2-6, P2-7)', () => {
  const week = [5, 9, 3, 7, 2, 8, 6];
  const paths = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('path')).map((path) => path.getAttribute('d'));

  it('scales to the compared days it draws, not the hidden tail', () => {
    const month = Array.from({ length: 30 }, (_, i) => (i % 5) + 1);
    const { container, rerender } = render(
      <Sparkline values={week} ghost={month} tips={[]} label="l" rtl />,
    );
    const before = paths(container);
    rerender(
      <Sparkline values={week} ghost={[...month.slice(0, 29), 1e9]} tips={[]} label="l" rtl />,
    );
    expect(paths(container)).toEqual(before);
    rerender(<Sparkline values={[5, 9, 3, 70, 2, 8, 6]} ghost={month} tips={[]} label="l" rtl />);
    expect(paths(container)[1]).not.toEqual(before[1]);
    expect(paths(container)[2]).not.toEqual(before[2]); // the dashed line rescaled too
  });

  /** A year in a chart narrower than its days (320 px), with its picks kept like a caller does. */
  function year(rtl: boolean) {
    const days = Array.from({ length: 366 }, (_, i) => i);
    const picks: (number | null)[] = [];
    function Chart() {
      const [selected, setSelected] = useState<number | null>(null);
      return (
        <Sparkline
          values={days}
          tips={days.map((day) => ({ title: `day ${String(day)}` }))}
          label="year"
          dayLabel="days"
          rtl={rtl}
          selected={selected}
          onSelect={(next) => {
            picks.push(next);
            setSelected(next);
          }}
        />
      );
    }
    render(<Chart />);
    const slider = screen.getByRole('slider', { name: 'days' });
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 320, height: 96 }),
    );
    return { slider, picks };
  }

  it('is one control a keyboard walks day by day, arrows as the eye sees them', async () => {
    const user = userEvent.setup();
    const { slider, picks } = year(true);
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(0);
    await user.tab();
    expect(slider).toHaveFocus();
    await user.keyboard('{Home}');
    expect(slider).toHaveAttribute('aria-valuenow', '1');
    expect(slider).toHaveAttribute('aria-valuetext', 'day 0');
    for (let day = 1; day < 366; day += 1) await user.keyboard('{ArrowLeft}'); // RTL: ← is later
    expect(picks).toEqual(Array.from({ length: 366 }, (_, i) => i));
    expect(slider).toHaveAttribute('aria-valuetext', 'day 365');
    await user.keyboard('{ArrowLeft}');
    expect(slider).toHaveAttribute('aria-valuenow', '366'); // the last day stays the last
    await user.keyboard('{ArrowRight}{Home}{End}');
    expect(picks.slice(-3)).toEqual([364, 0, 365]);
    expect(screen.getByRole('tooltip')).toHaveTextContent('day 365');
    await user.keyboard('{Escape}');
    expect(slider).not.toHaveAttribute('aria-valuenow');
  });

  it('picks the day under a finger, more days than pixels, first day at the start side', () => {
    const rtl = year(true);
    fireEvent.pointerDown(rtl.slider, { clientX: 319.9, pointerType: 'touch' });
    fireEvent.pointerDown(rtl.slider, { clientX: 0, pointerType: 'touch' });
    expect(rtl.picks).toEqual([0, 365]);
    cleanup();
    const ltr = year(false);
    fireEvent.pointerDown(ltr.slider, { clientX: 0, pointerType: 'touch' });
    fireEvent.pointerMove(ltr.slider, { clientX: 0.5, pointerType: 'touch', buttons: 1 });
    expect(ltr.picks).toEqual([0, 1]); // half a pixel on is the next day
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

describe('Histogram and StackBar', () => {
  it('Histogram: counts above, labels below, the marker on the emphasised bar, each explained', async () => {
    const user = userEvent.setup();
    render(
      <Histogram
        label="three buckets"
        marker="median"
        bars={[
          { key: 'a', value: 2, text: 'two', label: 'short', tip: { title: 'short: 2' } },
          {
            key: 'b',
            value: 5,
            text: 'five',
            label: 'mid',
            tip: { title: 'mid: 5' },
            emphasis: true,
          },
          { key: 'c', value: 1, text: 'one', label: 'long', tip: { title: 'long: 1' }, striped: 1 },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: 'three buckets' })).toBeInTheDocument();
    expect(screen.getAllByText('median')).toHaveLength(1);
    for (const text of ['two', 'five', 'one', 'short', 'mid', 'long'])
      expect(screen.getByText(text)).toBeInTheDocument();
    await user.hover(screen.getByText('one'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('long: 1');
  });

  it('StackBar: a segment per part above 0, every part in the legend', () => {
    const { container } = render(
      <StackBar
        label="mix"
        parts={[
          { key: 'x', value: 3, tone: 'red', name: 'calls', text: '3' },
          { key: 'y', value: 1, tone: 'blue', name: 'messages', text: '1' },
          { key: 'z', value: 0, tone: 'green', name: 'visits', text: '0' },
        ]}
      />,
    );
    const bar = screen.getByRole('img', { name: 'mix' });
    expect(bar.children).toHaveLength(2);
    expect((bar.children[0] as HTMLElement).style.width).toBe('75%');
    expect(container).toHaveTextContent('visits 0');
  });
});

describe('Delta', () => {
  it('colours a change by what is better, not by its direction', () => {
    render(
      <>
        <Delta change={12} text="۲۴٪" label="more contracts" />
        <Delta change={2} text="۱۰۰٪" label="more cancellations" goodWhen="down" />
        <Delta change={-6} text="۶ روز" label="shorter" goodWhen="down" />
        <Delta change={5} text="۳۴٪" label="left" goodWhen="neither" />
        <Delta change={0} text="بی‌تغییر" label="same" />
      </>,
    );
    const tone = (name: string) => screen.getByRole('img', { name }).dataset.tone;
    expect(tone('more contracts')).toBe('good');
    expect(tone('more cancellations')).toBe('bad');
    expect(tone('shorter')).toBe('good');
    expect(tone('left')).toBe('flat');
    expect(tone('same')).toBe('flat');
    expect(screen.getByRole('img', { name: 'more contracts' })).toHaveTextContent('▲ ۲۴٪');
    expect(screen.getByRole('img', { name: 'shorter' })).toHaveTextContent('▼ ۶ روز');
    expect(screen.getByRole('img', { name: 'same' })).toHaveTextContent(/^بی‌تغییر$/);
  });
});

describe('ghost series', () => {
  it('draws the other period behind the columns, on one scale', () => {
    const { container } = render(
      <>
        <StackedColumns
          label="stacked"
          columns={[
            { key: 'a', tip: { title: 'a' }, bottom: 1, top: 1, ghost: 4 },
            { key: 'b', tip: { title: 'b' }, bottom: 2, top: 0, ghost: 0 },
          ]}
        />
        <MarkedColumns
          label="marked"
          columns={[{ key: 'a', tip: { title: 'a' }, value: 2, ghost: 4 }]}
        />
        <Sparkline values={[1, 2, 3]} ghost={[3, 2, 1, 9]} tips={[]} label="line" rtl />
      </>,
    );
    const ghosts = container.querySelectorAll<HTMLElement>('[style*="chart-ghost"]');
    expect(ghosts).toHaveLength(3);
    // The ghost is the tallest, so it fills the stacked chart's drawing height (150 − 10).
    expect(ghosts[0]?.style.height).toBe('140px');
    expect(ghosts[2]?.style.height).toBe('110px');
    // The dashed line stops at this period's last point; 9 past it doesn't raise the scale.
    const dashed = container.querySelector('path[stroke-dasharray]');
    expect(dashed?.getAttribute('d')?.split('L')).toHaveLength(3);
  });
});

describe('Ribbons', () => {
  it('draws one ribbon per part with contracts, keeps a row for 0, and mirrors left to right', () => {
    const parts = [
      { key: 'a', value: 3, tone: 'red' },
      { key: 'b', value: 0, tone: 'blue' },
      { key: 'c', value: 1, tone: 'grey', dashed: true },
    ];
    const { container, rerender } = render(<Ribbons parts={parts} rowHeight={56} gap={8} rtl />);
    const svg = container.querySelector('svg');
    // Three rows of 56 and two gaps: the zero part keeps its row.
    expect(svg).toHaveAttribute('viewBox', '0 0 220 184');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    const paths = container.querySelectorAll('path');
    expect(paths).toHaveLength(2);
    expect(paths[1]).toHaveAttribute('stroke-dasharray', '4 3');
    expect(svg?.getAttribute('style')).toBeNull();
    rerender(<Ribbons parts={parts} rowHeight={56} gap={8} rtl={false} />);
    expect(container.querySelector('svg')?.getAttribute('style')).toContain('scaleX(-1)');
  });

  it('keeps its inset clear at the total’s top and bottom', () => {
    const { container } = render(
      <Ribbons
        parts={[{ key: 'a', value: 1, tone: 'red' }]}
        rowHeight={56}
        gap={8}
        rtl
        inset={20}
      />,
    );
    // One part: from y = 20 to y = 56 − 20 at the total's side.
    expect(container.querySelector('path')?.getAttribute('d')).toMatch(
      /^M220,20\.0 .* 220,36\.0 Z$/,
    );
  });
});
