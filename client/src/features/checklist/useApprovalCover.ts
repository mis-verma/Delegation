import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import type { Role } from '../../api/auth';
import { isHeadRole, type DepartmentLead } from '../../lib/departmentHead';
import { departmentsQueryOptions } from '../../lib/departmentsQuery';
import { reportingDepartmentIds } from '../departments/departmentOptions';
import { approvalCoverApi, type NewApprovalCover } from '../../api/approvalCover';
import { useEntityMutation, handleQueryRetry, notifyError } from '../../lib/queryHelpers';

const COVER_KEY = ['approval-cover'] as const;
const PEOPLE_KEY = ['approval-cover', 'people'] as const;
const REFRESH_KEYS = [COVER_KEY, ['checklist-instances'], ['tickets'], ['tasks'], ['dashboard']] as const;

export const useApprovalCoverQuery = () =>
  useQuery({ queryKey: COVER_KEY, queryFn: approvalCoverApi.list, staleTime: 30_000, retry: handleQueryRetry });

const COVER_ROLES: readonly Role[] = ['ADMIN', 'PC', 'MANAGER', 'SENIOR'];

export type ApproverProfile = DepartmentLead & { id: string };

export const useApprovers = (): ApproverProfile[] => {
  const { user } = useAuth();
  const eligible = !!user && COVER_ROLES.includes(user.role);
  const cover = useQuery({ queryKey: COVER_KEY, queryFn: approvalCoverApi.list, staleTime: 60_000, retry: handleQueryRetry, enabled: eligible });
  const received = cover.data?.received;
  const coversHead = !!received?.some((row) => row.active && isHeadRole(row.fromRole));
  const { data: departments } = useQuery({ ...departmentsQueryOptions(), enabled: coversHead });
  return useMemo(() => {
    if (!user) return [];
    const own: ApproverProfile = { id: user.id, role: user.role, departmentId: user.departmentId, reportingDepartmentIds: user.reportingDepartmentIds };
    const borrowed = (received ?? [])
      .filter((row) => row.active)
      .map((row): ApproverProfile => ({
        id: user.id,
        role: row.fromRole === 'ADMIN' ? 'PC' : row.fromRole,
        departmentId: row.fromDepartmentId,
        reportingDepartmentIds: reportingDepartmentIds(departments ?? [], row.fromDepartmentId),
      }));
    return [own, ...borrowed];
  }, [user, received, departments]);
};

export const useCoverPeopleQuery = () =>
  useQuery({ queryKey: PEOPLE_KEY, queryFn: approvalCoverApi.people, staleTime: 5 * 60_000, retry: handleQueryRetry });

export const useStartApprovalCoverMutation = () =>
  useEntityMutation({
    mutationFn: (payload: NewApprovalCover) => approvalCoverApi.create(payload),
    invalidateKeys: REFRESH_KEYS,
    successMessage: 'Cover started',
    errorFallback: "Couldn't start the cover. Try again.",
  });

export const useStopApprovalCoverMutation = () => {
  const queryClient = useQueryClient();
  const refresh = () => REFRESH_KEYS.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
  const mutation = useMutation({
    mutationFn: (id: string) => approvalCoverApi.remove(id),
    onSuccess: (_result, id) => {
      refresh();
      toast.success('Cover stopped', {
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            approvalCoverApi.restore(id)
              .then(() => { refresh(); toast.success('Cover is back on'); })
              .catch((err) => { refresh(); notifyError(err, "Couldn't bring the cover back. Set a new one instead."); });
          },
        },
      });
    },
    onError: (err, id) => {
      refresh();
      notifyError(err, "Couldn't stop the cover. Try again.", { retry: () => mutation.mutate(id) });
    },
  });
  return mutation;
};
