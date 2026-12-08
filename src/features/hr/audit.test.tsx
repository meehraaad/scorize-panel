import { render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { useDirty } from '@/lib/useDirty';
import { firstName } from './format';
import { MonthBar } from './pay/components/MonthBar';

describe('the name a page calls someone by', () => {
  it('skips a title and keeps a phone number whole', () => {
    expect(firstName('دکتر سارا احمدی')).toBe('سارا');
    expect(firstName('مهندس  علی رضایی')).toBe('علی');
    expect(firstName('Dr. Sara Ahmadi')).toBe('Sara');
    expect(firstName('آرش وحیدی')).toBe('آرش');
    expect(firstName('09121234567')).toBe('09121234567');
    expect(firstName('')).toBe('');
  });
});

describe('a form with typed changes', () => {
  it('is dirty only once its values differ from what it opened with', () => {
    const { result, rerender } = renderHook(({ value }) => useDirty(value), {
      initialProps: { value: { amount: '', note: '' } },
    });
    expect(result.current).toBe(false);
    rerender({ value: { amount: '12', note: '' } });
    expect(result.current).toBe(true);
    rerender({ value: { amount: '', note: '' } });
    expect(result.current).toBe(false);
  });
});

describe('the month bar', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('fa');
    await i18n.loadNamespaces('hr');
  });

  it('stops at its latest month', () => {
    const month = { year: 1405, month: 9 };
    const { rerender } = render(
      <MonthBar month={month} shift={0} onShift={() => undefined} latest={0} />,
    );
    expect(screen.getByRole('button', { name: 'ماه بعد' })).toBeDisabled();
    rerender(<MonthBar month={month} shift={0} onShift={() => undefined} />);
    expect(screen.getByRole('button', { name: 'ماه بعد' })).toBeEnabled();
  });
});
