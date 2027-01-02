import { useMemo, useState } from 'react';
import { Check, ClipboardCheck, Clock, Info, TriangleAlert } from 'lucide-react';
import { LEAVE_RECORDER_ROLES } from '../../api/auth';
import type { AssignableUser } from '../../api/users';
import { Skeleton, type DateRangeValue } from '../../components';
import { useAuth } from '../../context/AuthContext';
import { DAY_PARTS, DEFAULT_HALF_DAY_TIME, halfHours, halfText, isHalfDay, type DayPart } from '../../lib/dayPart';
import { dayFromKey, keyFromDay } from '../../lib/dayText';
import { leadsDepartment } from '../../lib/departmentHead';
import { useIsPhone } from '../../lib/useMediaQuery';
import { AssigneeField } from '../assignees/AssigneeField';
import { PhoneFormRow } from '../tasks/phone/form/PhoneFormRow';
import { PhonePickRow } from '../tasks/phone/form/PhonePickRow';
import { useAssignableUsersQuery } from '../tickets/hook';
import { FormBlock, FormChoices, FormDays, FormInfo, FormRows, FormText } from '../workPage/form/FormFields';
import { FormWindow } from '../workPage/form/FormWindow';
import { useCreateLeaveMutation, useLeavePreviewQuery, useLeaveRulesQuery, useStoreManagers } from './hook';
import { LEAVE_REASONS, REASON_MAX, addDays, joinReason, leaveDays, openWorkText, plural, quickLeaves, type LeaveReason } from './leaveDisplay';
import { UncoveredNotice } from './UncoveredNotice';

// Everyone can go back 7 days; the server's /leave/rules is the source of truth.
const SAFE_BACKDATE_DAYS = 7;

const REASON_CHOICES = LEAVE_REASONS.map((value) => ({ value, label: value }));
const NO_DAYS: DateRangeValue = { from: null, to: null };

const nameOf = (u: AssignableUser) => `${u.firstName} ${u.lastName ?? ''}`.trim();

export const LeaveForm = ({ today, onClose }: { today: string; onClose: () => void }) => {
  const isPhone = useIsPhone();
  const { user } = useAuth();
  const myId = user?.id ?? '';
  const { managedStoreIds, hasStoreManager } = useStoreManagers();
  const canRecordOthers = !!user && (LEAVE_RECORDER_ROLES.includes(user.role) || managedStoreIds.length > 0);
  const isHead = user?.role === 'MANAGER' || user?.role === 'SENIOR';
  const isOrgWide = user?.role === 'ADMIN' || user?.role === 'PC';

  const [userId, setUserId] = useState(canRecordOthers ? '' : myId);
  const [days, setDays] = useState<DateRangeValue>(NO_DAYS);
  const [part, setPart] = useState<DayPart>('FULL');
  const [kind, setKind] = useState<LeaveReason | null>(null);
  const [remark, setRemark] = useState('');

  const { data: rules } = useLeaveRulesQuery();
  const { data: people, isPending: peoplePending } = useAssignableUsersQuery(undefined, undefined, undefined, canRecordOthers);
  const create = useCreateLeaveMutation();

  const forSelf = userId === myId;
  const isRequest = forSelf && !isOrgWide;

  const pickable = useMemo<AssignableUser[]>(() => {
    const all = people ?? [];
    const others = all
      .filter((p) => p.id !== myId && p.role !== 'OWNER' && (isOrgWide || (p.role !== 'ADMIN' && p.role !== 'PC' && (leadsDepartment(user, p.departmentId) || (!!p.storeId && managedStoreIds.includes(p.storeId))))))
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    if (!user) return others;
    const me = all.find((p) => p.id === myId);
    return [{ id: myId, firstName: `${me?.firstName ?? user.name ?? 'Me'} (me)`, lastName: me?.lastName ?? null, email: user.email, role: user.role, departmentId: user.departmentId, occupation: me?.occupation }, ...others];
  }, [people, isOrgWide, managedStoreIds, myId, user]);

  const startDate = days.from ? keyFromDay(days.from) : '';
  const endDate = days.to ? keyFromDay(days.to) : startDate;
  const ready = !!userId && !!startDate;
  // Half a day is always one day, so a longer pick is for whole days.
  const dayPart: DayPart = startDate === endDate ? part : 'FULL';
  const asked = { userId, startDate, endDate, dayPart };
  const preview = useLeavePreviewQuery(ready ? asked : null);
  const quickPicks = useMemo(() => quickLeaves(today), [today]);
  const quick = quickPicks.find(({ from, to }) => startDate === from && endDate === to)?.value ?? null;
  const halfDayTime = rules?.halfDayTime ?? DEFAULT_HALF_DAY_TIME;
  const splitsShift = isHalfDay(dayPart);
  const approver = [!isHead && 'your team head', hasStoreManager && 'your store manager', 'Admin or PC'].filter(Boolean).join(', ');
  const openWork = preview.data && openWorkText(preview.data);

  const pickQuick = (key: string) => {
    const pick = quickPicks.find(({ value }) => value === key)!;
    setDays({ from: dayFromKey(pick.from), to: dayFromKey(pick.to) });
  };
  /** Half a day without a date yet, or after picking several, is taken on the first day. */
  const pickPart = (next: DayPart) => {
    setPart(next);
    if (!isHalfDay(next) || (startDate && startDate === endDate)) return;
    const day = days.from ?? dayFromKey(today);
    setDays({ from: day, to: day });
  };

  const submit = () => create.mutate({ ...asked, reason: joinReason(kind, remark) || undefined }, { onSuccess: onClose });

  const personField = (
    <AssigneeField
      single
      hideLabel
      selectedIds={userId ? [userId] : []}
      onChange={(ids) => setUserId(ids[0] ?? '')}
      users={pickable}
      isLoading={peoplePending}
      emptyText="Nobody you can add leave for."
      pickerTitle="Who is away?"
      allowCreate={false}
      trigger={isPhone ? <PhoneFormRow label="Person" value={pickable.find((p) => p.id === userId) && nameOf(pickable.find((p) => p.id === userId)!)} /> : undefined}
    />
  );

  return (
    <FormWindow
      title={canRecordOthers ? 'Add leave' : 'Ask for leave'}
      description="Approved leave skips the checklists of those days, so the score does not drop."
      submitLabel={isRequest ? 'Send request' : 'Save leave'}
      ready={ready && !preview.isError}
      saving={create.isPending}
      dirty={!!startDate || !!kind || !!remark.trim()}
      summary={ready && `${leaveDays(asked)} off. ${isRequest ? `Goes to ${approver}.` : 'Approved straight away.'}`}
      onClose={onClose}
      onSubmit={submit}
    >
      {canRecordOthers && (isPhone ? <FormRows>{personField}</FormRows> : <FormBlock label="Person">{personField}</FormBlock>)}
      <FormChoices label="Quick choice" options={quickPicks} value={quick} onPick={pickQuick} className="grid-cols-3" />
      <FormRows>
        <FormDays value={days} onChange={setDays} minDate={dayFromKey(addDays(today, -(rules?.backdateDays ?? SAFE_BACKDATE_DAYS)))} />
        {isPhone && <PhonePickRow label="Reason" title="Reason" subtitle="You can leave this out." placeholder="Optional" noneLabel="No reason" options={REASON_CHOICES} selected={kind ? [kind] : []} onChange={([next]) => setKind((next as LeaveReason | undefined) ?? null)} />}
      </FormRows>
      <FormChoices label="How much of the day?" options={DAY_PARTS} value={dayPart} onPick={pickPart} />
      {splitsShift && <FormInfo icon={Clock}>Off in the {halfText(dayPart)}, {halfHours(dayPart, halfDayTime)}. Only checklists that fall fully in that half are skipped. The rest {forSelf ? 'stay with you' : 'stay with them'}.</FormInfo>}
      {!isPhone && <FormChoices label="Reason" optional className="grid-cols-[repeat(4,auto)]" options={REASON_CHOICES} value={kind} onPick={(next) => setKind(kind === next ? null : next)} />}
      <FormText label="Remark" optional multiline value={remark} onChange={setRemark} maxLength={REASON_MAX - (kind ? kind.length + 3 : 0)} placeholder={isRequest ? 'Anything your team head should know' : 'Anything to note'} />

      {ready && preview.isPending && <Skeleton className="h-5 w-3/4" />}
      {preview.isError && <p role="alert" className="text-sm font-medium text-danger max-sm:px-1">{preview.error instanceof Error ? preview.error.message : "Couldn't check these days."}</p>}
      {!!preview.data?.runs && <FormInfo icon={ClipboardCheck}><b>{plural(preview.data.runs, 'checklist')}</b> {splitsShift ? 'in that half' : 'on these days'} will be removed{isRequest && ' when it is approved'}.</FormInfo>}
      {preview.data && <UncoveredNotice names={preview.data.uncovered} mine={forSelf} />}
      {openWork && <FormInfo icon={TriangleAlert}><b>Still open for {forSelf ? 'you' : 'them'}:</b> {openWork}. Hand them over first.</FormInfo>}
      {userId && (isRequest
        ? !ready && <FormInfo icon={Info}>{approver.replace(/^./, (c) => c.toUpperCase())} will approve or reject it within a day.</FormInfo>
        : <FormInfo icon={Check}>Approved straight away, because you are adding it.</FormInfo>)}
    </FormWindow>
  );
};
