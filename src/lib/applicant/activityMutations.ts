import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { uploadFile, type UploadMessages } from '@/lib/upload';
import { APPLICANT_KEY } from './approval';
import { BASE, type ActivityResponse } from './activities';

function useActivityMutation<T>(mutationFn: (variables: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    // An answer can change other pages too (a closed form task, a paid instalment).
    onSuccess: () => client.invalidateQueries({ queryKey: APPLICANT_KEY }),
  });
}

export function useRespondActivity() {
  return useActivityMutation(({ id, response }: { id: number; response: ActivityResponse }) =>
    api(`${BASE}/${String(id)}/respond/`, { method: 'POST', body: { response } }),
  );
}

export function useUploadActivity() {
  return useActivityMutation(
    ({ id, file, messages }: { id: number; file: File; messages?: UploadMessages }) => {
      const body = new FormData();
      body.append('file', file);
      return uploadFile(`${BASE}/${String(id)}/respond/`, body, file, messages);
    },
  );
}

/** "Later": out of the list for 24 hours. */
export function useSnoozeActivity() {
  return useActivityMutation((id: number) =>
    api(`${BASE}/${String(id)}/snooze/`, { method: 'POST' }),
  );
}

/** Only for activities that aren't required (409 otherwise). */
export function useDismissActivity() {
  return useActivityMutation((id: number) =>
    api(`${BASE}/${String(id)}/dismiss/`, { method: 'POST' }),
  );
}
