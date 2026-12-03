import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { FINANCE_API, FINANCE_KEY, type Currency } from './api';
import type { MonthValue } from './boardApi';
import type {
  Asset,
  AssetKind,
  AssetPrice,
  Partner,
  PastePreview,
  Pasted,
  WriterRate,
} from './nextApi';

/** The next phases' writes (`nextApi.ts` holds their reads, which the routes preload). */
// Writes: each refreshes everything finance shows.

const post = <T>(path: string, body: unknown = {}) =>
  api<T>(`${FINANCE_API}/${path}`, { method: 'POST', body });

function useFinanceWrite<V, T>(send: (value: V) => Promise<T>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => void client.invalidateQueries({ queryKey: FINANCE_KEY }),
  });
}

export const useNewWriterRate = () =>
  useFinanceWrite((body: { writer: number | null; kind: string; amount: number; starts: string }) =>
    post<WriterRate>('writers/rates/', body),
  );

export const useDeleteWriterRate = () =>
  useFinanceWrite((id: number) =>
    api(`${FINANCE_API}/writers/rates/${String(id)}/`, { method: 'DELETE' }),
  );

export const usePreviewPaste = () =>
  useMutation({
    mutationFn: ({ account, text }: { account: number; text: string }) =>
      post<PastePreview>(`accounts/${String(account)}/sms/paste/`, { text, preview: true }),
  });

export const usePaste = () =>
  useFinanceWrite(({ account, text }: { account: number; text: string }) =>
    post<Pasted>(`accounts/${String(account)}/sms/paste/`, { text }),
  );

export interface AssetWrite {
  kind: AssetKind;
  title: string;
  holder?: string;
  currency?: Currency;
  amount?: number | null;
  symbol?: string;
  quantity?: string | null;
  depreciation?: string;
  starts?: string | null;
  person?: number | null;
  instalment?: number | null;
  pay_from?: number | null;
  paid?: number | null;
}

export const useNewAsset = () =>
  useFinanceWrite((body: AssetWrite) => post<Asset>('assets/', body));

export const useSellAsset = () =>
  useFinanceWrite(({ id, to, amount }: { id: number; to: number; amount: number }) =>
    post(`assets/${String(id)}/sell/`, { to, amount }),
  );

export const useNewPrice = () =>
  useFinanceWrite((body: { symbol: string; price: string; currency: Currency }) =>
    post<AssetPrice>('assets/prices/', body),
  );

export const useSettleItem = (month: MonthValue) =>
  useFinanceWrite((body: { kind: string; ref: number; outcome: 'paid' | 'moved'; note: string }) =>
    post(`closes/${month}/items/`, body),
  );

export const useCloseMonth = (month: MonthValue) =>
  useFinanceWrite(
    (body: {
      reserve_percent: string;
      legs: { partner: number; wallet: number; amount: number }[];
    }) => post(`closes/${month}/close/`, body),
  );

export const useReopenMonth = (month: MonthValue) =>
  useFinanceWrite((reason: string) => post(`closes/${month}/reopen/`, { reason }));

export const useNewPartner = () =>
  useFinanceWrite(
    (body: { name: string; role: Partner['role']; preference: Partner['preference'] }) =>
      post<Partner>('partners/', body),
  );

export const useEditPartner = () =>
  useFinanceWrite(({ id, ...body }: Partial<Partner> & { id: number }) =>
    api<Partner>(`${FINANCE_API}/partners/${String(id)}/`, { method: 'PATCH', body }),
  );

export const useNewShares = () =>
  useFinanceWrite((body: { starts: MonthValue; shares: { partner: number; percent: string }[] }) =>
    post('partners/shares/', body),
  );
