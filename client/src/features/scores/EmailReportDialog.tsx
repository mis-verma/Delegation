import { useMemo, useState } from 'react';
import { Mail, MailX, Send } from 'lucide-react';
import type { ExplorerModule, ExplorerRecurrence, ScoreEmailSubject } from '../../api/scores';
import { Button, Combobox, InlineError, Modal, NoticeBanner, PeoplePicker, Textarea, type ComboboxOption } from '../../components';
import { Segmented } from '../../components/segmented';
import { userLabel } from '../../components/userMultiSelect/people';
import { useAuth } from '../../context/AuthContext';
import { FormField } from '../admin/users/FormField';
import { useDepartmentsQuery, useStoresQuery } from '../tickets/hook';
import { teamDepartmentIds } from '../departments/departmentOptions';
import { MAX_EMAIL_PEOPLE, isPinnedToDepartment, suggestedRecipients, type EmailSubject } from './scoreEmail';
import { useScoreEmailRecipients, useSendScoreEmail } from './useScoreEmail';

const KINDS: readonly { value: ScoreEmailSubject; label: string; shortLabel?: string }[] = [
  { value: 'org', label: 'All stores', shortLabel: 'All' },
  { value: 'store', label: 'Store' },
  { value: 'department', label: 'Department', shortLabel: 'Dept' },
  { value: 'person', label: 'Person' },
];
const HEAD_KINDS = KINDS.filter((k) => k.value === 'department' || k.value === 'person');

const PLACEHOLDER: Record<Exclude<ScoreEmailSubject, 'org'>, string> = { store: 'Pick a store', department: 'Pick a department', person: 'Pick a person' };
const NOTE_LIMIT = 500;

interface EmailReportDialogProps {
  /** What the page was showing, so the report starts there. */
  initial: EmailSubject;
  from: string;
  to: string;
  periodLabel: string;
  module?: ExplorerModule;
  recurrence?: ExplorerRecurrence;
  onClose: () => void;
}

/** Sends the score report of a store, a department, a person or the whole organisation to people in the app. */
export const EmailReportDialog = ({ initial, from, to, periodLabel, module, recurrence, onClose }: EmailReportDialogProps) => {
  const { user } = useAuth();
  const pinned = isPinnedToDepartment(user?.role);
  const recipients = useScoreEmailRecipients();
  const { data: stores = [] } = useStoresQuery(!pinned);
  const { data: departments = [] } = useDepartmentsQuery();
  const send = useSendScoreEmail(onClose);

  const [subject, setSubject] = useState(initial);
  // Null until the sender changes the list, so the suggestion follows whatever the report is about.
  const [picked, setPicked] = useState<string[] | null>(null);
  const [note, setNote] = useState('');

  const people = useMemo(() => recipients.data?.people ?? [], [recipients.data]);
  const sendTo = useMemo(() => picked ?? suggestedRecipients(subject, people), [picked, subject, people]);
  const departmentName = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);

  const ownTeam = useMemo(() => (pinned && user?.departmentId ? teamDepartmentIds(departments, user.departmentId) : null), [pinned, departments, user]);

  const options = useMemo<ComboboxOption[]>(() => {
    if (subject.kind === 'store') return stores.map((s) => ({ value: s.id, label: s.name }));
    if (subject.kind === 'department') return departments.filter((d) => !pinned || d.id === user?.departmentId).map((d) => ({ value: d.id, label: d.name }));
    if (subject.kind !== 'person') return [];
    return people
      .filter((p) => p.role !== 'OWNER' && (!pinned || (!!p.departmentId && !!ownTeam?.has(p.departmentId))))
      .map((p) => ({ value: p.id, label: userLabel(p), hint: p.departmentId ? departmentName.get(p.departmentId) : undefined }));
  }, [subject.kind, stores, departments, people, pinned, ownTeam, user?.departmentId, departmentName]);

  const changeSubject = (next: EmailSubject) => {
    setSubject(next);
    setPicked(null);
  };
  const changeKind = (kind: ScoreEmailSubject) =>
    changeSubject({ kind, id: kind === initial.kind ? initial.id : kind === 'department' && pinned ? user?.departmentId ?? '' : '' });

  const notSetUp = recipients.data?.emailConfigured === false;
  const tooMany = sendTo.length > MAX_EMAIL_PEOPLE;
  const ready = !notSetUp && !tooMany && sendTo.length > 0 && (subject.kind === 'org' || !!subject.id);
  const submit = () =>
    send.mutate({ subject: subject.kind, id: subject.id || undefined, from, to, module, recurrence, recipientIds: sendTo, note: note.trim() || undefined });

  return (
    <Modal
      open
      onClose={onClose}
      dirty={!send.isPending && (picked !== null || note.trim() !== '')}
      size="md"
      icon={<Mail className="size-5" />}
      title="Email the score report"
      description={periodLabel}
      footer={(
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={send.isPending}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={!ready} isLoading={send.isPending} className="gap-2">
            <Send className="size-4" aria-hidden />
            {sendTo.length > 1 ? `Send to ${sendTo.length}` : 'Send'}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        {notSetUp && <NoticeBanner tone="warning" icon={MailX}>Email is not set up on the server yet, so reports cannot be sent. Export the file instead.</NoticeBanner>}
        <FormField label="Report on" htmlFor="email-report-subject">
          <div className="flex flex-col gap-2">
            <Segmented label="What the report is about" options={pinned ? HEAD_KINDS : KINDS} value={subject.kind} onChange={changeKind} />
            {subject.kind !== 'org' && (
              <Combobox
                key={subject.kind}
                id="email-report-subject"
                label={PLACEHOLDER[subject.kind]}
                value={subject.id}
                onChange={(id) => changeSubject({ kind: subject.kind, id })}
                options={options}
                isLoading={subject.kind === 'person' && recipients.isPending}
                placeholder={PLACEHOLDER[subject.kind]}
                searchPlaceholder="Search by name"
              />
            )}
          </div>
        </FormField>
        <FormField
          label="Send to"
          error={tooMany ? `Pick at most ${MAX_EMAIL_PEOPLE} people at a time.` : undefined}
          hint={picked === null && sendTo.length > 0 ? `${people.filter((p) => sendTo.includes(p.id)).map(userLabel).join(', ')}` : 'Each person gets their own email with the report and an Excel file.'}
        >
          {recipients.isError && !recipients.data
            ? <InlineError message="We couldn't load the people." onRetry={() => void recipients.refetch()} />
            : <PeoplePicker title="Send to" people={people} departments={departments} selected={sendTo} onChange={setPicked} emptyHint={recipients.isPending ? <p className="px-2 py-2 text-sm text-text-muted">Loading people…</p> : undefined} />}
        </FormField>
        <Textarea id="email-report-note" label="Note (optional)" rows={3} maxLength={NOTE_LIMIT} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Say what they should look at" />
      </div>
    </Modal>
  );
};
