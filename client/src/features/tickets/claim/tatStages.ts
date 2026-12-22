import type { Ticket } from '../../../api/ticket';

export type TatStageKey = 'assign' | 'work' | 'total';

export interface TatStage {
  key: TatStageKey;
  label: string;
  hint: string;
  /** null while the stage has not started. */
  ms: number | null;
  running: boolean;
  late: boolean;
  note: string;
}

type StageFields = Pick<Ticket,
  'createdAt' | 'closedAt' | 'status' | 'submittedAt' | 'tatDueAt' | 'awaitingHeadApproval'
  | 'claimOpenedAt' | 'claimedAt' | 'declinedAt' | 'assignmentApprovedAt' | 'assignmentApprover'
  | 'headClaimedAt' | 'headClaimer' | 'assignee'>;

const at = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
};

const span = (start: number, end: number | null, now: number) => Math.max(0, (end ?? now) - start);

/**
 * The clock stops when the work is handed in, as it does for the scores: waiting for approval is not the
 * person's time. A ticket sent back keeps its old hand-in time, so that only counts while it is handed in.
 */
export const ticketTatStages = (ticket: StageFields, now: number): TatStage[] => {
  const created = at(ticket.createdAt) ?? now;
  const declined = at(ticket.declinedAt);
  const finished = ticket.status === 'PENDING_APPROVAL' || ticket.status === 'CLOSED';
  const doneAt = finished ? at(ticket.submittedAt) ?? at(ticket.closedAt) : null;
  const due = at(ticket.tatDueAt);
  const stages: TatStage[] = [];

  const assigned = at(ticket.assignmentApprovedAt) ?? declined;
  if (assigned !== null || ticket.awaitingHeadApproval) {
    stages.push({
      key: 'assign',
      label: 'To assign',
      hint: 'From raised to the department head deciding',
      ms: span(created, assigned, now),
      running: assigned === null,
      late: false,
      note: assigned === null
        ? at(ticket.headClaimedAt) === null ? 'Waiting' : ticket.headClaimer?.firstName ?? 'Head'
        : ticket.assignmentApprover?.firstName ?? (declined !== null ? 'Declined' : 'Head'),
    });
  }

  const claimed = at(ticket.claimedAt);
  if (claimed !== null || at(ticket.claimOpenedAt) !== null) {
    const end = doneAt ?? declined;
    stages.push({
      key: 'work',
      label: 'To finish',
      hint: 'From claimed to handed in',
      ms: claimed === null ? null : span(claimed, end, now),
      running: claimed !== null && end === null,
      late: claimed !== null && due !== null && (end ?? now) > due,
      note: claimed === null ? 'Not claimed' : ticket.assignee?.firstName ?? 'Nobody',
    });
  }

  const end = doneAt ?? declined;
  stages.push({
    key: 'total',
    label: 'Total',
    hint: 'From raised to handed in',
    ms: span(created, end, now),
    running: end === null && !finished,
    late: false,
    note: end === null ? 'So far' : declined !== null && doneAt === null ? 'Declined' : 'Finished',
  });
  return stages;
};

export const formatTatSpan = (ms: number): string => {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
};
