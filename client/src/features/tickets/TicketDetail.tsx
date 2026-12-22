import { useCallback, useMemo, useRef, useState } from 'react';
import { UPLOADS_BASE } from '../../lib/uploadsBase';
import { AlarmClock, RotateCcw, ShieldCheck, Flag, Building2, CalendarDays, User, Store as StoreIcon, Layers, AlertCircle, ArrowRightLeft, Ban } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useStoresQuery,
  useTicketQuery,
  useUpdateTicketMutation,
  useDeleteTicketMutation,
  useAssignableUsersQuery,
  useVerifyTicketMutation,
  useAddTicketStatusUpdateMutation,
  useDepartmentsQuery,
  useDeclineTicketMutation,
  useReopenDeclinedMutation,
} from './hook';
import { Button, ImageLightbox, PriorityChip } from '../../components';
import {
  DETAIL_ASIDE_CLASS, DETAIL_BODY_CLASS, DETAIL_FOOTER_CLASS, DETAIL_GRID_CLASS, DETAIL_MAIN_CLASS, DETAIL_SENT_CLASS, DETAIL_SHEET_CLASS, DETAIL_TITLE_CLASS,
} from '../../components/detailLayout';
import { isViewableKind, mediaKindFromMime, type LightboxItem } from '../../components/imageLightbox';
import { DeclineTicketDialog } from './detail/DeclineTicketDialog';
import { RedirectTicketDialog } from './detail/RedirectTicketDialog';
import { TicketHeadDecision } from './detail/TicketHeadDecision';
import { ClaimBanner } from './claim/ClaimBanner';
import { isAwaitingClaim } from './claim/ticketClaim';
import { TicketTatStages } from './claim/TicketTatStages';
import { HeadApprovedBanner } from './detail/HeadApprovedBanner';
import { ProgressUpdatesPanel } from './detail/ProgressUpdatesPanel';
import { OverdueBanner } from './detail/OverdueBanner';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { useCategoriesQuery } from '../settings/hook';
import { DetailLabelsField } from '../tags/DetailLabelsField';
import { useAuth } from '../../context/AuthContext';
import { OWN_SCOPE_ROLES } from '../../api/auth';
import { getTicketStatusLabel } from '../../lib/ticketStatusLabel';
import { getInitials } from '../../lib/getInitials';
import { avatarColorClass } from '../../lib/avatarColors';
import { errorMessage } from '../../lib/queryHelpers';
import { STATUS_OPTIONS, STATUS_UPDATE_OPTIONS, HAND_IN_LABEL } from './detail/detailConstants';
import { PRIORITY_CONFIG, formatDueLabel, ticketTat } from './ticketDisplay';
import { TatChip } from '../../components/tatChip';
import { useSharedNow } from '../../lib/useSharedNow';
import { TicketDetailHeader } from './detail/TicketDetailHeader';
import { DETAIL_ROWS_CLASS, DETAIL_VALUE_CLASS, DetailRow } from '../../components/detailRow';
import { PROPERTY_TRIGGER_CLASS, dueTone } from './detail/propertyStyles';
import { TicketPriorityChipPicker } from './form/TicketPriorityChipPicker';
import { VerificationNoteBanner } from '../../components/verificationBanner';
import { TicketDescription } from './detail/TicketDescription';
import { TicketAttachments } from './detail/TicketAttachments';
import { TicketEditForm } from './detail/TicketEditForm';
import { canChangeTicket, canWithdrawTicket } from './ticketPermissions';
import { TicketForm } from './TicketForm';
import { TicketStatusHistory } from './detail/TicketStatusHistory';
import { TicketActivitySheet } from './detail/TicketActivitySheet';
import { TicketVerificationActions } from './detail/TicketVerificationActions';
import { TicketStatusMenu } from './detail/TicketStatusMenu';
import { TicketStatusRemarkDialog } from './TicketStatusRemarkDialog';
import { ChecklistPanel } from './ChecklistPanel';
import { useConfirm } from '@/components/confirmDialog';
import type { AssignableUser } from '../../api/users';
import type { Role } from '../../api/auth';
import { AssigneeField } from '../assignees/AssigneeField';
import { DETAIL_HEADING_CLASS } from '../tasks/taskFormFieldStyles';
import { RESTRICTED_STATUSES, type Ticket, type TicketAttachment, type TicketStatus, type RestrictedStatus, type CaptureMethod } from '../../api/ticket';
import { canApproveTicket, isFinalApproval } from '../../lib/ticketApproval';
import { PhotoReviewContext } from '../checklist/instance/photoReviewContext';
import { useApprovers } from '../checklist/useApprovalCover';
import { TicketApprovalTrail } from './detail/TicketApprovalTrail';
import { ticketScore } from '../../lib/itemScore';
import { ItemScoreCard } from '../../components/itemScoreCard/ItemScoreCard';

interface TicketDetailProps {
  ticket: Ticket;
  onClose: () => void;
}

const EDIT_FORM_ID = 'ticket-edit-form';

const formatRaised = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const day = d.toLocaleDateString(undefined, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  return `${day}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })}`;
};
const dueText = (text: string) => text.replace(/^Due\s+/i, '').replace(/^./, (c) => c.toUpperCase());
const ROUTING_ROLES: readonly Role[] = ['ADMIN', 'PC', 'MANAGER', 'SENIOR'];
const MOVABLE_STATUSES: readonly TicketStatus[] = ['OPEN', 'IN_PROGRESS', 'ON_HOLD'];

export const TicketDetail = ({ ticket: initialTicket, onClose }: TicketDetailProps) => {
  const { data: fresh, isPending } = useTicketQuery(initialTicket.id);
  const ticket = fresh ?? initialTicket;

  const { user: currentUser } = useAuth();
  const approvers = useApprovers();
  const role = currentUser?.role;
  const isAdmin = role === 'ADMIN' || role === 'PC';
  const isVerifier = isAdmin;
  const coverLeadership = approvers.some((a) => a.role === 'ADMIN' || a.role === 'PC');
  const ownScope = !!role && OWN_SCOPE_ROLES.includes(role);
  const canChangeStatus = canChangeTicket(currentUser, ticket);
  const canEdit = canChangeStatus && ticket.status !== 'CLOSED';
  const canRoute = canEdit && !!role && ROUTING_ROLES.includes(role);
  const canWithdraw = !!fresh && canWithdrawTicket(currentUser, ticket);
  const canRemovePhoto = (a: TicketAttachment) =>
    role === 'ADMIN' || (canEdit && !a.statusUpdateId);

  const updateMut = useUpdateTicketMutation();
  const editMut = useUpdateTicketMutation({ inlineError: true });
  const labelsMut = useUpdateTicketMutation({ silent: true });
  const deleteMut = useDeleteTicketMutation({ withdraw: !isAdmin });
  const verifyMut = useVerifyTicketMutation();
  const declineMut = useDeclineTicketMutation();
  const reopenMut = useReopenDeclinedMutation();
  const [declining, setDeclining] = useState(false);

  const { data: assignableUsers } = useAssignableUsersQuery(ticket.departmentId ?? undefined);
  const { data: departments } = useDepartmentsQuery();
  const assigneeOptions: AssignableUser[] | undefined = ticket.assignee && assignableUsers && !assignableUsers.some(u => u.id === ticket.assignee!.id)
    ? [...assignableUsers, { id: ticket.assignee.id, firstName: ticket.assignee.firstName, lastName: null, email: ticket.assignee.email, role: ticket.assignee.role as Role, departmentId: null }]
    : assignableUsers;
  const departmentName = ticket.departmentId ? departments?.find(d => d.id === ticket.departmentId)?.name : undefined;
  const { data: stores } = useStoresQuery();
  const { data: categories } = useCategoriesQuery();
  const storeName = ticket.storeId ? stores?.find(s => s.id === ticket.storeId)?.name : undefined;
  const categoryName = ticket.categoryId ? categories?.find(c => c.id === ticket.categoryId)?.name : undefined;
  const categoryLine = [categoryName, ticket.subcategory?.name].filter(Boolean).join(' › ');
  const raisedByUser = assignableUsers?.find(u => u.id === ticket.userId);
  const raisedByName = ticket.userId === currentUser?.id
    ? 'You'
    : raisedByUser ? `${raisedByUser.firstName} ${raisedByUser.lastName ?? ''}`.trim() : null;

  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [previewGroup, setPreviewGroup] = useState<string[] | undefined>(undefined);
  const openPreview = useCallback((url: string, group?: string[]) => {
    setPreviewGroup(group);
    setPreviewImage(url);
  }, []);
  const previewItems = useMemo<LightboxItem[]>(() => {
    if (previewImage && previewGroup?.includes(previewImage)) return previewGroup.map((src) => ({ src, kind: 'image' as const }));
    return ticket.attachments.flatMap((a) => {
      const kind = mediaKindFromMime(a.mimeType);
      return isViewableKind(kind) ? [{ src: `${UPLOADS_BASE}${a.url}`, kind, name: a.originalFilename }] : [];
    });
  }, [ticket.attachments, previewImage, previewGroup]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [movingDepartment, setMovingDepartment] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const statusUpdateMut = useAddTicketStatusUpdateMutation(ticket.id);

  const confirm = useConfirm();
  const confirmDiscard = () => confirm({
    title: 'Discard changes?',
    description: 'Your edits to this ticket will be lost.',
    confirmLabel: 'Discard',
    cancelLabel: 'Keep editing',
    variant: 'danger',
  });

  const requestClose = () => {
    if (!(editing && editDirty)) {
      onClose();
      return true;
    }
    return confirmDiscard().then((ok) => {
      if (ok) onClose();
      return ok;
    });
  };

  const startEditing = () => {
    editMut.reset();
    setEditDirty(false);
    setEditing(true);
  };
  const cancelEditing = async () => {
    if (editDirty && !(await confirmDiscard())) return;
    setEditing(false);
    setEditDirty(false);
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Delete this ticket?',
      description: `"${ticket.title}" will be removed from every list for everyone working on it. An admin can still see it in the audit history.`,
      confirmLabel: 'Delete ticket',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (!ok) return;
    deleteMut.mutate(ticket.id, { onSuccess: onClose });
  };

  const handleWithdraw = async () => {
    const ok = await confirm({
      title: 'Withdraw this ticket?',
      description: `"${ticket.title}" will be taken off every list. Nobody has started on it yet, so nothing is lost. If you still need it later, raise it again.`,
      confirmLabel: 'Withdraw ticket',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (!ok) return;
    deleteMut.mutate(ticket.id, { onSuccess: onClose });
  };

  const due = formatDueLabel(ticket);
  const tat = ticketTat(ticket, useSharedNow());

  const [quickStatusPick, setQuickStatusPick] = useState<RestrictedStatus | null>(null);
  const [sendingAgain, setSendingAgain] = useState(false);
  const [quickStatusPhotos, setQuickStatusPhotos] = useState<File[]>([]);
  const [quickStatusCaptureMethod, setQuickStatusCaptureMethod] = useState<CaptureMethod>('GALLERY');

  const addQuickStatusPhotos = (files: FileList | null, method: CaptureMethod) => {
    if (!files || !files.length) return;
    setQuickStatusPhotos(prev => [...prev, ...Array.from(files)]);
    setQuickStatusCaptureMethod(method);
  };

  const showVerify = ticket.status === 'PENDING_APPROVAL' && canApproveTicket(approvers, ticket);
  const awaitingHead = !!ticket.awaitingHeadApproval && !ticket.declinedAt;
  const workerCanMove = canChangeStatus
    && !awaitingHead
    && ticket.status !== 'CLOSED'
    && ticket.status !== 'PENDING_APPROVAL'
    && (!ownScope || ticket.assigneeId === currentUser?.id);
  const statusOptions = showVerify || awaitingHead || !!ticket.declinedAt || isAwaitingClaim(ticket)
    ? []
    : (isVerifier ? STATUS_OPTIONS : workerCanMove ? STATUS_UPDATE_OPTIONS : [])
      .filter(s => s.value !== ticket.status && s.value !== 'CLOSED')
      .map(s => (s.value === 'PENDING_APPROVAL' ? { ...s, label: HAND_IN_LABEL } : s));

  const handlePickStatus = (next: TicketStatus) => {
    const sendingBack = ticket.status === 'CLOSED' || ticket.status === 'PENDING_APPROVAL';
    if (next === 'ON_HOLD' || next === 'PENDING_APPROVAL' || (sendingBack && (RESTRICTED_STATUSES as readonly string[]).includes(next))) setQuickStatusPick(next as RestrictedStatus);
    else if ((RESTRICTED_STATUSES as readonly string[]).includes(next)) statusUpdateMut.mutate({ status: next as RestrictedStatus });
    else updateMut.mutate({ id: ticket.id, payload: { status: next } });
  };

  const statusLabel = ticket.declinedAt ? 'Declined' : getTicketStatusLabel(ticket.status);
  const assigneeName = ticket.assignee?.firstName ?? null;
  const isDepartmentHead = approvers.some((a) => (a.role === 'MANAGER' || a.role === 'SENIOR') && !!a.departmentId && a.departmentId === ticket.departmentId);
  const canDecline = !ticket.declinedAt
    && !awaitingHead
    && (ticket.status === 'OPEN' || ticket.status === 'IN_PROGRESS' || ticket.status === 'ON_HOLD')
    && (isAdmin || coverLeadership || (isDepartmentHead && ticket.userId !== currentUser?.id));
  const canApproveAssignment = awaitingHead && (isAdmin || coverLeadership || isDepartmentHead);
  const canReopenDeclined = !!ticket.declinedAt && (isAdmin || coverLeadership || isDepartmentHead);
  const canSendAgain = !!ticket.declinedAt && ticket.userId === currentUser?.id;
  const canMoveDepartment = isAdmin && canEdit && !editing && !ticket.declinedAt && MOVABLE_STATUSES.includes(ticket.status);
  const canChangeDue = !ownScope && ticket.status !== 'PENDING_APPROVAL';
  const formOpen = editing && canEdit;
  const showPriorityRow = !(formOpen && !ownScope);
  const showDueRow = !(formOpen && canChangeDue);
  const showFooter = editing || showVerify || statusOptions.length > 0 || canWithdraw || canDecline || canReopenDeclined || canSendAgain;
  const showLoadingBar = isPending && initialTicket.statusUpdates === undefined;

  return (
    <Sheet open onOpenChange={v => { if (!v) return requestClose(); }}>
      <SheetContent
        showCloseButton={false}
        onInteractOutside={(e) => { if (editing && editDirty) e.preventDefault(); }}
        ref={sheetRef}
        onOpenAutoFocus={(e) => { e.preventDefault(); sheetRef.current?.focus({ preventScroll: true }); }}
        className={DETAIL_SHEET_CLASS}
      >
        {showLoadingBar && (
          <div className="absolute top-0 left-0 right-0 z-50 h-[3px] w-full bg-primary-500/15 overflow-hidden" aria-hidden>
            <div className="h-full bg-primary-500 w-1/2 rounded-r-full animate-[slide_1.5s_ease-in-out_infinite]" />
          </div>
        )}

        <TicketDetailHeader
          ticket={ticket}
          statusLabel={statusLabel}
          raisedByName={raisedByName}
          onEdit={canEdit && !editing ? startEditing : undefined}
          onShowActivity={() => setActivityOpen(true)}
          onDelete={role === 'ADMIN' ? handleDelete : undefined}
          isDeleting={deleteMut.isPending}
        />

        <div className={DETAIL_BODY_CLASS}>
          <div className={DETAIL_GRID_CLASS}>
            <div className={DETAIL_MAIN_CLASS}>
              {formOpen ? (
                <TicketEditForm
                  ticket={ticket}
                  formId={EDIT_FORM_ID}
                  canChangeDue={canChangeDue}
                  canChangePriority={!ownScope}
                  onDirtyChange={setEditDirty}
                  onSave={(payload) => editMut.mutate({ id: ticket.id, payload }, { onSuccess: () => { setEditing(false); setEditDirty(false); } })}
                  onCancel={() => { setEditing(false); setEditDirty(false); }}
                />
              ) : (
                <div className="flex flex-col gap-2">
                  <h2 className={DETAIL_TITLE_CLASS}>{ticket.title}</h2>
                  <TicketDescription description={ticket.description} />
                </div>
              )}

              {ticket.declinedAt && !editing && (
                <div className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-3" role="status">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-danger text-white" aria-hidden="true">
                    <Ban size={16} strokeWidth={2.4} />
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="t-card font-display font-bold text-danger">
                      Declined{ticket.decliner ? ` by ${ticket.decliner.firstName}` : ''}
                    </p>
                    {ticket.declineReason && <p className="text-sm font-medium text-text-secondary leading-relaxed break-words">{ticket.declineReason}</p>}
                  </div>
                </div>
              )}
              {due?.overdue && !ticket.declinedAt && !editing && (
                <OverdueBanner since={due.text} canPost={workerCanMove && ticket.status === 'IN_PROGRESS'} composerId={`progress-${ticket.id}`} />
              )}
              {!awaitingHead && !ticket.declinedAt && !!ticket.assignmentApprovedAt && ticket.status !== 'PENDING_APPROVAL' && ticket.status !== 'CLOSED' && (
                <HeadApprovedBanner approver={ticket.assignmentApprover} approvedAt={ticket.assignmentApprovedAt} departmentName={departmentName} />
              )}
              {awaitingHead && (
                <TicketHeadDecision
                  key={ticket.id}
                  ticket={ticket}
                  departmentName={departmentName}
                  canDecide={canApproveAssignment}
                  isDeclining={declineMut.isPending}
                  onDecline={() => setDeclining(true)}
                />
              )}
              {isAwaitingClaim(ticket) && <ClaimBanner ticket={ticket} departmentName={departmentName} />}
              <TicketTatStages ticket={ticket} />
              {!ticket.declinedAt && <TicketApprovalTrail ticket={ticket} />}
              {!ticket.declinedAt && <VerificationNoteBanner note={ticket.verificationNote} approved={ticket.status === 'CLOSED'} verifiedBy={ticket.verifiedBy} title={ticket.autoClosedAt ? 'Closed automatically' : undefined} />}
            </div>

            <aside
              aria-label="Ticket properties"
              className={DETAIL_ASIDE_CLASS}
            >
              <dl className={DETAIL_ROWS_CLASS}>
                <DetailRow label="Assignee" icon={User} tone="bg-primary-800" className="max-lg:col-span-2">
                  {canRoute ? (
                    <div className="w-full min-w-0">
                      <AssigneeField
                        single
                        hideLabel
                        selectedIds={ticket.assigneeId ? [ticket.assigneeId] : []}
                        onChange={ids => updateMut.mutate({ id: ticket.id, payload: { assigneeId: ids[0] ?? null } })}
                        users={assigneeOptions}
                      />
                    </div>
                  ) : (
                    <span className={cn('inline-flex min-w-0 items-center gap-1.5', DETAIL_VALUE_CLASS)}>
                      <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full t-meta font-bold', assigneeName ? cn('text-white', avatarColorClass(assigneeName)) : 'bg-surface-hover text-text-light')}>
                        {assigneeName ? getInitials(assigneeName) : <User size={14} />}
                      </span>
                      <span className={cn('truncate', !assigneeName && 'text-text-muted')}>{assigneeName ?? 'Nobody yet'}</span>
                    </span>
                  )}
                </DetailRow>

                {showPriorityRow && (
                  <DetailRow label="Priority" icon={Flag} tone={PRIORITY_CONFIG[ticket.priority].solid} className="max-lg:col-span-2">
                    {canEdit && !ownScope ? (
                      <TicketPriorityChipPicker
                        value={ticket.priority}
                        onChange={(priority) => updateMut.mutate({ id: ticket.id, payload: { priority } })}
                        fullWidth
                        triggerClassName={PROPERTY_TRIGGER_CLASS}
                      />
                    ) : (
                      <PriorityChip meta={PRIORITY_CONFIG[ticket.priority]} />
                    )}
                  </DetailRow>
                )}

                {(departmentName || canMoveDepartment) && (
                  <DetailRow label="Team" icon={Building2} tone="bg-coral-500" className={canMoveDepartment ? 'max-lg:col-span-2' : undefined}>
                    <span className={departmentName ? DETAIL_VALUE_CLASS : 't-meta text-text-muted'}>{departmentName ?? 'No department'}</span>
                    {canMoveDepartment && (
                      <button
                        type="button"
                        onClick={() => setMovingDepartment(true)}
                        className="ml-auto inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 t-meta font-display font-semibold text-primary-700 outline-none transition-colors duration-150 hover:bg-primary-500/10 focus-visible:ring-2 focus-visible:ring-primary-500/40 dark:text-primary-300 pointer-coarse:h-11"
                      >
                        <ArrowRightLeft className="size-4" aria-hidden="true" />
                        {departmentName ? 'Change' : 'Set'}
                      </button>
                    )}
                  </DetailRow>
                )}

                {due && showDueRow && (
                  <DetailRow label="Due" icon={due.overdue ? AlarmClock : CalendarDays} tone={dueTone(due.overdue)} className="max-lg:col-span-2">
                    <span className={cn(DETAIL_VALUE_CLASS, due.overdue && 'text-danger')}>{dueText(due.text)}</span>
                    <TatChip tat={tat} className="ml-auto" />
                  </DetailRow>
                )}

                {storeName && (
                  <DetailRow label="Store" icon={StoreIcon} tone="bg-info">
                    <span className={DETAIL_VALUE_CLASS}>{storeName}</span>
                  </DetailRow>
                )}

                {categoryLine && (
                  <DetailRow label="Category" icon={Layers} tone="bg-success">
                    <span className={DETAIL_VALUE_CLASS}>{categoryLine}</span>
                  </DetailRow>
                )}
              </dl>

              {ticket.reviewers.length > 0 && (
                <div className="flex items-center gap-2 t-meta text-text-secondary">
                  <ShieldCheck size={14} className="text-text-light shrink-0" />
                  <span className="min-w-0 break-words">
                    Reviewers: {ticket.reviewers.map((r) => `${r.firstName}${r.lastName ? ` ${r.lastName}` : ''}`).join(', ')}
                  </span>
                </div>
              )}

              {!ticket.declinedAt && <ItemScoreCard scoreAt={(now) => ticketScore(ticket, now)} noun="ticket" />}

              <DetailLabelsField
                current={ticket.tags ?? []}
                onSave={(tagIds) => labelsMut.mutate({ id: ticket.id, payload: { tagIds } })}
                canCreate={isVerifier}
                readOnly={!canEdit}
                iconOnly
                lockApplied
                headingClassName={DETAIL_HEADING_CLASS}
              />
            </aside>

            <div className={DETAIL_MAIN_CLASS}>
              {ticket.status === 'IN_PROGRESS' && !ticket.declinedAt && !awaitingHead && !editing && (
                <ProgressUpdatesPanel ticket={ticket} canPost={workerCanMove} onPreview={openPreview} />
              )}

              <TicketAttachments
                ticketId={ticket.id}
                attachments={ticket.attachments ?? []}
                canEdit={canEdit}
                canRemove={canRemovePhoto}
                onPreview={setPreviewImage}
              />

              {((ticket.checklists?.length ?? 0) > 0 || (isAdmin && ticket.status !== 'CLOSED' && !ticket.declinedAt)) && (
                <PhotoReviewContext.Provider value={showVerify ? { kind: 'ticket', ownerId: ticket.id } : null}>
                  <ChecklistPanel ticketId={ticket.id} checklists={ticket.checklists} workerIds={ticket.assignee ? [ticket.assignee.id] : []} />
                </PhotoReviewContext.Provider>
              )}

              <TicketStatusHistory ticket={ticket} departmentName={departmentName} onPreview={openPreview} />

              <p className={DETAIL_SENT_CLASS}>
                <CalendarDays size={12} className="shrink-0 text-text-light" strokeWidth={2.25} aria-hidden="true" />
                {raisedByName ? `Sent by ${raisedByName}` : 'Sent'}, {formatRaised(ticket.createdAt)}
              </p>
            </div>
          </div>
        </div>

        {showFooter && (
          editing ? (
            <div className={cn(DETAIL_FOOTER_CLASS, 'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end')}>
              {editMut.isError && (
                <p role="alert" className="flex items-start gap-1.5 t-meta font-medium font-display text-danger min-w-0 sm:mr-auto">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden />
                  <span className="min-w-0 break-words">{errorMessage(editMut.error, "Couldn't save the ticket. Try again.")}</span>
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button variant="outline" size="sm" onClick={cancelEditing} disabled={editMut.isPending} className="font-display">
                  Cancel
                </Button>
                <Button type="submit" form={EDIT_FORM_ID} variant="primary" size="sm" isLoading={editMut.isPending} className="font-display">
                  Save
                </Button>
              </div>
            </div>
          ) : (
            <div className={cn(DETAIL_FOOTER_CLASS, 'flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end')}>
              {showVerify && (
                <div className="min-w-0 sm:flex-1 sm:basis-72 sm:max-w-md">
                  <TicketVerificationActions
                    ticketTitle={ticket.title}
                    isPending={verifyMut.isPending}
                    finalApproval={isFinalApproval(currentUser, ticket)}
                    onApprove={() => verifyMut.mutate({ id: ticket.id, payload: { action: 'APPROVE' } }, { onSuccess: onClose })}
                    onSendBack={note => verifyMut.mutate({ id: ticket.id, payload: { action: 'REJECT', note } }, { onSuccess: onClose })}
                  />
                </div>
              )}
              {canSendAgain && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setSendingAgain(true)}
                  className="font-display"
                >
                  <RotateCcw size={14} aria-hidden />
                  Edit and send again
                </Button>
              )}
              {canReopenDeclined && (
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={reopenMut.isPending}
                  disabled={reopenMut.isPending}
                  onClick={() => reopenMut.mutate({ id: ticket.id })}
                  className="font-display"
                >
                  <RotateCcw size={14} aria-hidden />
                  Reopen ticket
                </Button>
              )}
              {statusOptions.length > 0 && (
                <TicketStatusMenu
                  options={statusOptions}
                  current={ticket.status}
                  onPick={handlePickStatus}
                  isBusy={updateMut.isPending || statusUpdateMut.isPending}
                />
              )}
              {canDecline && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeclining(true)}
                  disabled={declineMut.isPending}
                  className="max-sm:order-last max-sm:self-center sm:order-first font-display text-danger hover:text-danger hover:bg-danger/10"
                >
                  <Ban size={14} aria-hidden />
                  Decline ticket
                </Button>
              )}
              {canWithdraw && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleWithdraw}
                  isLoading={deleteMut.isPending}
                  disabled={deleteMut.isPending}
                  className="max-sm:order-last max-sm:self-center sm:order-first font-display text-danger hover:text-danger hover:bg-danger/10"
                >
                  Withdraw ticket
                </Button>
              )}
            </div>
          )
        )}

        <ImageLightbox src={previewImage} items={previewItems} onChange={setPreviewImage} onClose={() => setPreviewImage(null)} />

        <TicketActivitySheet ticketId={ticket.id} open={activityOpen} onOpenChange={setActivityOpen} />

        <DeclineTicketDialog
          open={declining}
          ticketTitle={ticket.title}
          isPending={declineMut.isPending}
          onCancel={() => setDeclining(false)}
          onConfirm={(reason) => declineMut.mutate({ id: ticket.id, reason }, { onSuccess: () => setDeclining(false) })}
        />

        {canMoveDepartment && (
          <RedirectTicketDialog
            open={movingDepartment}
            ticketTitle={ticket.title}
            currentDepartmentId={ticket.departmentId ?? null}
            departments={departments ?? []}
            isPending={updateMut.isPending}
            onCancel={() => setMovingDepartment(false)}
            title="Move to another department"
            description="Pick the right department. Its head claims and assigns it, and the clock restarts there. Total time still counts from when the ticket was raised."
            confirmLabel="Move ticket"
            onConfirm={(departmentId) => updateMut.mutate(
              { id: ticket.id, payload: { departmentId, assigneeId: null } },
              { onSuccess: () => setMovingDepartment(false) },
            )}
          />
        )}

      </SheetContent>

      {sendingAgain && (
        <TicketForm
          onClose={() => setSendingAgain(false)}
          prefill={{
            title: ticket.title,
            description: ticket.description,
            priority: ticket.priority,
            tagIds: (ticket.tags ?? []).map((t) => t.id),
          }}
        />
      )}

      {quickStatusPick && (
        <TicketStatusRemarkDialog
          ticket={ticket}
          toStatus={quickStatusPick}
          isSubmitting={statusUpdateMut.isPending}
          photos={quickStatusPhotos}
          onAddPhotos={addQuickStatusPhotos}
          onRemovePhoto={i => setQuickStatusPhotos(prev => prev.filter((_, idx) => idx !== i))}
          onCancel={() => { setQuickStatusPick(null); setQuickStatusPhotos([]); }}
          onConfirm={(remark) => {
            statusUpdateMut.mutate(
              {
                status: quickStatusPick,
                remark: remark || undefined,
                captureMethod: quickStatusPhotos.length ? quickStatusCaptureMethod : undefined,
                files: quickStatusPhotos,
              },
              { onSuccess: () => { setQuickStatusPick(null); setQuickStatusPhotos([]); } },
            );
          }}
        />
      )}
    </Sheet>
  );
};
