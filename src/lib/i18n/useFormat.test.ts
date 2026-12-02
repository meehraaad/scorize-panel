import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/lib/i18n';
import { useFormat } from './useFormat';

describe('price', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  const price = (amount: number, currency: string | null) => {
    const { result } = renderHook(() => useFormat());
    return result.current.price(amount, currency, (value) => `${value} toman`);
  };

  it('writes toman with the page text, with or without a currency code', () => {
    expect(price(1_500_000, 'IRT')).toBe('1,500,000 toman');
    expect(price(1_500_000, null)).toBe('1,500,000 toman');
  });

  it('writes other currencies as Intl does, not as toman', () => {
    expect(price(4200, 'EUR')).toBe('€4,200');
  });
});

describe('dates far ahead', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  const format = () => renderHook(() => useFormat()).result.current;
  const inDays = (days: number) => {
    const day = new Date();
    day.setHours(11, 15, 0, 0);
    day.setDate(day.getDate() + days);
    return day;
  };

  it('names the year of a date that is not this year', () => {
    const f = format();
    const nextYear = inDays(400);
    expect(f.dateShort(nextYear)).toContain(String(nextYear.getFullYear()));
    expect(f.weekday(nextYear)).toContain(String(nextYear.getFullYear()));
    expect(f.dateShort(new Date())).not.toContain(String(new Date().getFullYear()));
  });

  it('says only the weekday within the coming week, the date after it', () => {
    const f = format();
    expect(f.dayOrDate(inDays(3))).toBe(f.weekdayName(inDays(3)));
    expect(f.dayOrDate(inDays(20))).toBe(f.dateShort(inDays(20)));
  });
});
