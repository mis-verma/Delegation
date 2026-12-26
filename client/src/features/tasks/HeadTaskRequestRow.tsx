import { useState } from 'react';
import { PriorityChip } from '../../components/priorityChip';
import { DeclineTicketDialog } from '../tickets/detail/DeclineTicketDialog';
import { useApproveTaskAssignmentMutation, useDeclineTaskMutation, useRedirectTaskMutation } from './hook';
import { useAuth } from '../../context/AuthContext';
import { useDepartmentsQuery } from '../tickets/hook';
import { RedirectTicketDialog } from '../tickets/detail/RedirectTicketDialog';
import { RequestCard } from '../tickets/approvals/RequestCard';
import { formatShortDate } from './cardFields';
import { PRIORITY_MAP, taskCode } from './taskDisplay';
import { TaskDetail } from './TaskDetail';
import { leadsDepartment } from '../../lib/departmentHead';
import type { Task } from '../../api/task';

interface HeadTaskRequestRowProps {
  task: Task;
  index: number;
  now: number;
  raiserName?: string;
  assigneeName?: string;
  departmentName?: string;
}


export const HeadTaskRequestRow = ({ task, index, now, raiserName, assigneeName, departmentName }: HeadTaskRequestRowProps) => {
  const [open, setOpen] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const approveMut = useApproveTaskAssignmentMutation();
  const declineMut = useDeclineTaskMutation();
  const redirectMut = useRedirectTaskMutation();
  const { user } = useAuth();
  const { data: departments } = useDepartmentsQuery();
  const canRedirect = !!task.departmentId && (user?.role === 'ADMIN' || user?.role === 'PC' || leadsDepartment(user, task.departmentId));
  const busy = approveMut.isPending || declineMut.isPending || redirectMut.isPending;
  const meta = [
    `${raiserName ?? 'Someone'} → ${assigneeName ?? 'nobody yet'}`,
    departmentName,
    task.dueDate ? `Due ${formatShortDate(task.dueDate)}` : null,
  ].filter(Boolean).join(' • ');

  return (
    <>
      <RequestCard
        index={index}
        code={taskCode(task.id)}
        title={task.title}
        meta={meta}
        waitingSince={task.createdAt}
        now={now}
        pills={<PriorityChip meta={PRIORITY_MAP[task.priority]} />}
        onOpen={() => setOpen(true)}
        onDecline={() => setDeclining(true)}
        onApprove={() => approveMut.mutate({ id: task.id })}
        approveLabel="Approve"
        approving={approveMut.isPending}
        onWrongTeam={canRedirect ? () => setRedirecting(true) : undefined}
        busy={busy}
      />

      <DeclineTicketDialog
        noun="delegation"
        open={declining}
        ticketTitle={task.title}
        isPending={declineMut.isPending}
        onCancel={() => setDeclining(false)}
        onConfirm={(reason) => declineMut.mutate({ id: task.id, reason }, { onSuccess: () => setDeclining(false) })}
      />

      <RedirectTicketDialog
        open={redirecting}
        ticketTitle={task.title}
        currentDepartmentId={task.departmentId}
        departments={departments ?? []}
        isPending={redirectMut.isPending}
        onCancel={() => setRedirecting(false)}
        onConfirm={(departmentId) => redirectMut.mutate(
          { id: task.id, departmentId },
          { onSuccess: () => setRedirecting(false) },
        )}
      />

      {open && <TaskDetail task={task} onClose={() => setOpen(false)} />}
    </>
  );
};
