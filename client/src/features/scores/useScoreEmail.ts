import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { scoreApi } from '../../api/scores';
import { useAuth } from '../../context/AuthContext';
import { handleQueryRetry } from '../../lib/queryHelpers';

export const useScoreEmailRecipients = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: ['scores', 'email-recipients'] as const,
    queryFn: scoreApi.emailRecipients,
    enabled: !!token,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: handleQueryRetry,
  });
};

export const useSendScoreEmail = (onSent: () => void) =>
  useMutation({
    mutationFn: scoreApi.email,
    onSuccess: ({ sent, failed }) => {
      const sentText = `Report emailed to ${sent} ${sent === 1 ? 'person' : 'people'}`;
      if (failed.length) toast.warning(sentText, { description: `Could not reach ${failed.join(', ')}.` });
      else toast.success(sentText);
      onSent();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't send the report. Try again."),
  });
