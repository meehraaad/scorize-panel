import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api/client';
import { APPLICANT_KEY } from '@/lib/applicant/approval';
import { uploadFile, type UploadMessages } from '@/lib/upload';
import { BASE, type TurkeyAnswers } from './turkey';

/** Every change refreshes the applicant panel: the home card and access follow the request. */
function useTurkeyMutation<T, R = unknown>(mutationFn: (variables: T) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => client.invalidateQueries({ queryKey: APPLICANT_KEY }),
  });
}

export function useStartTurkey() {
  return useTurkeyMutation((answers: TurkeyAnswers) =>
    api(`${BASE}/start/`, { method: 'POST', body: answers }),
  );
}

/** Uploads a document; it goes straight to the team for review (backend item H75). */
export function useUploadTurkeyDocument() {
  return useTurkeyMutation(
    ({ id, file, messages }: { id: number; file: File; messages?: UploadMessages }) => {
      const body = new FormData();
      body.append('file', file);
      return uploadFile(`${BASE}/documents/${String(id)}/upload/`, body, file, messages);
    },
  );
}

/** Texts the pledge code; answers how long until it may be sent again. */
export function useSendPledgeCode() {
  return useMutation({
    mutationFn: () => api<{ resend_in: number }>(`${BASE}/pledge/send-code/`, { method: 'POST' }),
  });
}

/** Signs the pledge. A wrong or expired code is a 400 with `code`. */
export function useSignPledge() {
  return useTurkeyMutation(({ code, version }: { code: string; version: string }) =>
    api(`${BASE}/pledge/sign/`, { method: 'POST', body: { code, version } }),
  );
}

export const isWrongCode = (error: unknown) => error instanceof ApiError && error.status === 400;
