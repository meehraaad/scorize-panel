import { useNavigate } from 'react-router';
import { ApiError } from '@/lib/api/client';
import { useBookConsultation } from '@/lib/applicant/journeyMutations';
import { toast } from '@/lib/toast';

/**
 * Books a consultation at a time: on to its purchase page (code, credit, how to pay), or straight
 * to the session when credit paid it. A time taken meanwhile says so (the times are read again).
 */
export function useBookSlot(messages: { booked: string; taken: string; error: string }) {
  const navigate = useNavigate();
  const book = useBookConsultation();
  const submit = (type: number, startsAt: string) =>
    book.mutate(
      { type, starts_at: startsAt },
      {
        onSuccess: ({ consultation, payment_id, paid }) => {
          if (!paid) void navigate(`/payments/${String(payment_id)}`);
          else {
            toast.success(messages.booked);
            void navigate(`/consultations/${String(consultation)}`);
          }
        },
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 400 ? messages.taken : messages.error,
          ),
      },
    );
  return { submit, pending: book.isPending };
}
