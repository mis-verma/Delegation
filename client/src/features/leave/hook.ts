import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { leaveApi, type LeaveDaysAsked, type LeaveEntry, type NewLeave } from '../../api/leave';
import { handleQueryRetry, invalidateScoreCaches } from '../../lib/queryHelpers';
import { useStoresQuery } from '../tickets/hook';

const KEY = ['leave'] as const;

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export const useLeaveQuery = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: KEY,
    queryFn: () => leaveApi.list(),
    enabled: !!token,
    retry: handleQueryRetry,
  });
};

/** Who decides leave by store: the stores this person manages, and whether their own store has a manager other than them. */
export const useStoreManagers = () => {
  const { user } = useAuth();
  const { data: stores } = useStoresQuery();
  return useMemo(() => {
    const ownManagerId = stores?.find((s) => s.id === user?.storeId)?.managerId;
    return {
      managedStoreIds: (stores ?? []).filter((s) => !!user && s.managerId === user.id).map((s) => s.id),
      hasStoreManager: !!ownManagerId && ownManagerId !== user?.id,
    };
  }, [stores, user]);
};

export const useLeaveRulesQuery = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...KEY, 'rules'],
    queryFn: () => leaveApi.rules(),
    enabled: !!token,
    staleTime: 60 * 60 * 1000,
    retry: handleQueryRetry,
  });
};

export const useLeavePreviewQuery = (params: LeaveDaysAsked | null) =>
  useQuery({
    queryKey: [...KEY, 'preview', params?.userId, params?.startDate, params?.endDate, params?.dayPart],
    queryFn: () => leaveApi.preview(params!),
    enabled: !!params,
    retry: false,
  });

/** Leave changes who is expected at work, so the checklists and scores are read again. */
export const useRefreshAfterLeave = () => {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: KEY });
    queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
    queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
    queryClient.invalidateQueries({ queryKey: ['team'] });
    queryClient.invalidateQueries({ queryKey: ['exceptions'] });
    invalidateScoreCaches(queryClient);
  }, [queryClient]);
};

export const useCreateLeaveMutation = () => {
  const refresh = useRefreshAfterLeave();
  return useMutation({
    mutationFn: (payload: NewLeave) => leaveApi.create(payload),
    onSuccess: (res) => {
      refresh();
      if (res.status === 'PENDING') {
        toast.success('Request sent. You will hear as soon as someone decides.');
        return;
      }
      toast.success(res.removedRuns > 0 ? `Leave saved. ${removedText(res.removedRuns)}` : 'Leave saved.');
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save the leave. Try again.")),
  });
};

const removedText = (n: number) => `${n} checklist${n === 1 ? '' : 's'} nobody had started ${n === 1 ? 'was' : 'were'} removed.`;

export const useRejectLeaveMutation = () => {
  const refresh = useRefreshAfterLeave();
  return useMutation({
    mutationFn: async ({ entry, note }: { entry: LeaveEntry; note: string }) => {
      if (entry.status === 'APPROVED') await leaveApi.takeBack(entry.id, note);
      else await leaveApi.decline(entry.id, note || undefined);
    },
    onSuccess: () => {
      refresh();
      toast.success('Leave rejected. They have been told.');
    },
    onError: (err) => {
      refresh();
      toast.error(errorMessage(err, "Couldn't save your decision. Try again."));
    },
  });
};

export const useRemoveLeaveMutation = () => {
  const refresh = useRefreshAfterLeave();
  return useMutation({
    mutationFn: ({ id }: { id: string; message: string }) => leaveApi.remove(id),
    onSuccess: (_res, { message }) => {
      refresh();
      toast.success(message);
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't remove the leave. Try again.")),
  });
};
