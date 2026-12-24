import { useState, type ReactNode } from 'react';
import { Ban, UserCheck } from 'lucide-react';
import { Button, Combobox, Modal, Textarea } from '../../../components';
import { cn } from '@/lib/utils';
import type { AccessRequest, GrantableRole } from '../../../api/accessRequests';
import { useDepartmentsQuery, useStoresQuery } from '../../tickets/hook';
import { departmentOptions } from '../../departments/departmentOptions';
import { ROLE_LABEL, ROLE_ORDER } from '../roleBadge';
import { useApproveAccessMutation, useDeclineAccessMutation } from './useAccessRequests';
import { requesterName } from './accessRequestDisplay';

const GRANTABLE: GrantableRole[] = ROLE_ORDER.filter((r): r is GrantableRole => r !== 'ADMIN' && r !== 'OWNER');

const PILL = 'flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 t-meta font-display font-semibold outline-none transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:min-h-9';
const PILL_STATE = {
  on: 'border-primary-500 bg-primary-500/10 text-primary-700 dark:text-primary-300',
  off: 'border-border text-text-secondary hover:border-border-hover',
} as const;

interface DialogProps {
  request: AccessRequest;
  onClose: () => void;
}

const ApproveBody = ({ request, onClose }: DialogProps) => {
  const [role, setRole] = useState<GrantableRole>('USER');
  const [departmentId, setDepartmentId] = useState('');
  const [storeId, setStoreId] = useState('');
  const departments = useDepartmentsQuery();
  const stores = useStoresQuery();
  const approve = useApproveAccessMutation();

  const submit = () =>
    approve.mutate(
      { id: request.id, payload: { role, departmentId: departmentId || undefined, storeId: storeId || undefined } },
      { onSuccess: onClose },
    );

  return (
    <Modal
      open
      onClose={onClose}
      title={`Approve ${requesterName(request)}`}
      description="Pick what they can do. You can change any of this later in their profile."
      icon={<UserCheck size={18} aria-hidden="true" />}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} className="pointer-coarse:h-11">Cancel</Button>
          <Button onClick={submit} isLoading={approve.isPending} className="pointer-coarse:h-11">Create account</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span id="grant-role" className="t-meta font-display font-semibold text-text-secondary">Role</span>
          <div role="radiogroup" aria-labelledby="grant-role" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GRANTABLE.map((r) => (
              <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)} className={cn(PILL, PILL_STATE[role === r ? 'on' : 'off'])}>
                {ROLE_LABEL[r]}
              </button>
            ))}
          </div>
        </div>
        <Combobox
          id="grant-department"
          label="Department"
          value={departmentId}
          onChange={setDepartmentId}
          isLoading={departments.isPending}
          placeholder="Search departments..."
          emptyOptionLabel="No department"
          options={departmentOptions(departments.data ?? [], stores.data ?? [])}
        />
        <Combobox
          id="grant-store"
          label="Store"
          value={storeId}
          onChange={setStoreId}
          isLoading={stores.isPending}
          placeholder="Search stores..."
          emptyOptionLabel="No store"
          options={(stores.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
        />
      </div>
    </Modal>
  );
};

const DeclineBody = ({ request, onClose }: DialogProps) => {
  const [note, setNote] = useState('');
  const decline = useDeclineAccessMutation();

  return (
    <Modal
      open
      onClose={onClose}
      title={`Decline ${requesterName(request)}?`}
      description="They get an email saying the request was not approved."
      icon={<Ban size={18} aria-hidden="true" />}
      iconTone="danger"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} className="pointer-coarse:h-11">Cancel</Button>
          <Button
            variant="danger"
            onClick={() => decline.mutate({ id: request.id, note: note.trim() || undefined }, { onSuccess: onClose })}
            isLoading={decline.isPending}
            className="pointer-coarse:h-11"
          >
            Decline
          </Button>
        </div>
      }
    >
      <Textarea id="decline-note" label="Reason (optional, included in the email)" rows={3} maxLength={191} value={note} onChange={(e) => setNote(e.target.value)} />
    </Modal>
  );
};

export type Decision = 'approve' | 'decline';

const BODY: Record<Decision, (props: DialogProps) => ReactNode> = { approve: ApproveBody, decline: DeclineBody };

export const DecideAccessDialog = ({ decision, ...props }: DialogProps & { decision: Decision }) => {
  const Body = BODY[decision];
  return <Body {...props} />;
};
