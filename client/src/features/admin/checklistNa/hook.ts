import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { checklistNaPolicyApi, type NaPolicyPayload } from '../../../api/checklistNaPolicy';
import { errorMessage } from '../../../lib/queryHelpers';

const MUTATION_KEY = ['checklist-na-policy'] as const;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const summary = ({ departmentIds, storeIds, naAllowed, naCommentRequired }: NaPolicyPayload): string => {
  const where = [
    departmentIds.length ? count(departmentIds.length, 'department', 'departments') : '',
    storeIds.length ? count(storeIds.length, 'store', 'stores') : '',
  ].filter(Boolean).join(' and ');
  if (naAllowed !== undefined) return `N/A ${naAllowed ? 'on' : 'off'} for ${where}`;
  return `${naCommentRequired ? 'Comment needed' : 'No comment needed'} for ${where}`;
};

export const useUpdateNaPolicyMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: MUTATION_KEY,
    mutationFn: (payload: NaPolicyPayload) => checklistNaPolicyApi.update(payload).then((r) => r.data),
    // Waits for the fresh lists, so the change counts as pending until they hold it and no switch jumps back.
    onSuccess: async (_data, payload) => {
      toast.success(summary(payload));
      void queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['departments'] }),
        queryClient.invalidateQueries({ queryKey: ['stores'] }),
      ]);
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save the N/A rules")),
  });
};

/** Changes on their way to the server, oldest first. */
export const usePendingNaChanges = () =>
  useMutationState({ filters: { mutationKey: MUTATION_KEY, status: 'pending' }, select: (mutation) => mutation.state.variables as NaPolicyPayload });
