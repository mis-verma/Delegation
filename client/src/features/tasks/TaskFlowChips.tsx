import { BellRing, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { IconChip } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { taskFlowState } from './taskFlow';
import type { Task } from '../../api/task';

export const TaskFlowChips = ({ task }: { task: Task }) => {
  const { user } = useAuth();
  const { awaiting, needsMyDecision, headApproved } = taskFlowState(task, user);

  return (
    <>
      {awaiting && (needsMyDecision ? (
        <IconChip icon={BellRing} tone="bg-alert" label="Needs your decision" />
      ) : (
        <IconChip icon={ShieldQuestion} tone="bg-status-verify" label="Head approval" />
      ))}
      {headApproved && (
        <IconChip
          icon={ShieldCheck}
          tone="bg-success-strong"
          label="Head approved"
          title={`Approved by ${task.assignmentApprover?.firstName ?? 'the department head'}`}
         
        />
      )}
    </>
  );
};
