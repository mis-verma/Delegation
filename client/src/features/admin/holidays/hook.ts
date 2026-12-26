import { useCallback } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '../../../context/AuthContext';
import { holidayApi, type HolidayChange, type NewHoliday } from '../../../api/holidays';
import { extraWorkingDayApi, type NewExtraWorkingDays } from '../../../api/extraWorkingDays';
import { handleQueryRetry, invalidateScoreCaches } from '../../../lib/queryHelpers';

const errorMessage = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const KEY = ['holidays'] as const;

export const useHolidaysQuery = (year: number) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...KEY, year],
    queryFn: () => holidayApi.getByYear(year).then(r => r.data),
    enabled: !!token,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

const useRefreshAfterChange = () => {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: KEY });
    queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
    invalidateScoreCaches(queryClient);
    queryClient.invalidateQueries({ queryKey: ['checklist-definitions'] });
  }, [queryClient]);
};

const runsNote = (removed: number) =>
  removed > 0 ? `${removed} checklist${removed === 1 ? '' : 's'} nobody had started ${removed === 1 ? 'was' : 'were'} removed for that day.` : undefined;

export const useCreateHolidayMutation = () => {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (payload: NewHoliday) => holidayApi.create(payload),
    onSuccess: (res) => {
      refresh();
      toast.success('Holiday added', { description: runsNote(res.removedRuns) });
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't add the holiday")),
  });
};

export const useCreateHolidaysMutation = () => {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (payload: NewHoliday[]) => holidayApi.createMany(payload),
    onSuccess: (res) => {
      refresh();
      const skipped = res.skipped ? `${res.skipped} already on the list.` : '';
      toast.success(res.created ? `${res.created} holiday${res.created === 1 ? '' : 's'} added` : 'Nothing new to add', {
        description: [runsNote(res.removedRuns), skipped].filter(Boolean).join(' ') || undefined,
      });
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't add the holidays")),
  });
};

export const useUpdateHolidayMutation = () => {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (payload: HolidayChange) => holidayApi.update(payload),
    onSuccess: (res) => {
      refresh();
      toast.success('Holiday saved', { description: runsNote(res.removedRuns) });
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't save the holiday")),
  });
};

export const previewHolidayClears = async (dates: string[], openDepartmentIds: readonly string[]) => {
  const results = await Promise.all(dates.map(d => holidayApi.preview(d, openDepartmentIds)));
  return results.reduce(
    (sum, r) => ({ untouchedRuns: sum.untouchedRuns + r.untouchedRuns, startedRuns: sum.startedRuns + r.startedRuns }),
    { untouchedRuns: 0, startedRuns: 0 },
  );
};

export const useDeleteHolidayMutation = () => {
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: (id: string) => holidayApi.remove(id),
    onSuccess: (res) => {
      refresh();
      toast.success('Holiday removed', {
        description: res.backfilled
          ? "Today's checklists appear in a moment, later ones when their day comes."
          : 'Past days are not filled in again.',
      });
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't remove the holiday")),
  });
};

const EXTRA_KEY = ['extra-working-days'] as const;

export const useExtraWorkingDaysQuery = (year: number, enabled = true) => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...EXTRA_KEY, year],
    queryFn: () => extraWorkingDayApi.getByYear(year).then(r => r.data),
    enabled: !!token && enabled,
    retry: handleQueryRetry,
    placeholderData: keepPreviousData,
  });
};

const useRefreshAfterExtraChange = () => {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: EXTRA_KEY });
    queryClient.invalidateQueries({ queryKey: ['checklist-instances'] });
    invalidateScoreCaches(queryClient);
  }, [queryClient]);
};

export const useCreateExtraWorkingDayMutation = () => {
  const refresh = useRefreshAfterExtraChange();
  return useMutation({
    mutationFn: (payload: NewExtraWorkingDays) => extraWorkingDayApi.create(payload),
    onSuccess: (res) => {
      refresh();
      const n = res.data.length;
      toast.success(n === 1 ? 'Extra working day added' : `${n} extra working days added`, { description: "Checklists for the people working are created on each day. Today's appear in a moment." });
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't add the extra working day")),
  });
};

export const useDeleteExtraWorkingDayMutation = () => {
  const refresh = useRefreshAfterExtraChange();
  return useMutation({
    mutationFn: (id: string) => extraWorkingDayApi.remove(id),
    onSuccess: (res) => {
      refresh();
      toast.success('Extra working day removed', { description: runsNote(res.removedRuns) });
    },
    onError: (err) => toast.error(errorMessage(err, "Couldn't remove the extra working day")),
  });
};

export const useMyExtraWorkingDaysQuery = () => {
  const { token } = useAuth();
  return useQuery({
    queryKey: [...EXTRA_KEY, 'mine'],
    queryFn: () => extraWorkingDayApi.mine(),
    enabled: !!token,
    retry: handleQueryRetry,
    staleTime: 10 * 60_000,
  });
};
