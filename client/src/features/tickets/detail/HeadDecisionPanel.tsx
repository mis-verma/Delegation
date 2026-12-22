import type { ReactNode } from 'react';
import { ArrowRight, Ban, Check, CircleCheck, Hand, Hourglass, Play, Send, ShieldQuestion, User, UserCheck } from 'lucide-react';
import { Button } from '../../../components';
import { avatarColorClass } from '../../../lib/avatarColors';
import { getInitials } from '../../../lib/getInitials';
import { haptic } from '../../../lib/haptics';

interface Person {
  firstName: string;
  lastName?: string | null;
}

export interface HeadClaimControl {
  claimedBy: string | null;
  canClaim: boolean;
  isClaiming: boolean;
  onClaim: () => void;
}

export interface DepartmentDecision {
  name: string;
  approved: boolean;
  approverName?: string;
  mine?: boolean;
}

interface HeadDecisionPanelProps {
  itemTitle: string;
  noun?: 'ticket' | 'delegation';
  raiser: Person | null;
  assignee: Person | null;
  departmentName?: string;
  departments?: DepartmentDecision[];
  canDecide: boolean;
  isApproving: boolean;
  isDeclining: boolean;
  onApprove: () => void;
  onDecline: () => void;
  children?: ReactNode;
  approveLabel?: string;
  approveDisabled?: boolean;
  decideStepLabel?: string;
  decideText?: string;
  claim?: HeadClaimControl;
}

const fullName = (p: Person) => `${p.firstName}${p.lastName ? ` ${p.lastName}` : ''}`.trim();

const PersonPill = ({ person, empty }: { person: Person | null; empty: string }) => {
  const name = person ? fullName(person) : null;
  return (
    <span className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 bg-surface py-1 pl-1 pr-3">
      {name ? (
        <span className={`flex size-7 shrink-0 items-center justify-center rounded-full t-meta font-bold text-white ${avatarColorClass(name)}`} aria-hidden="true">
          {getInitials(name)}
        </span>
      ) : (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-hover text-text-light" aria-hidden="true">
          <User size={14} />
        </span>
      )}
      <span className={`min-w-0 truncate t-card font-display font-semibold ${name ? 'text-text' : 'text-text-muted'}`}>{name ?? empty}</span>
    </span>
  );
};

type StepState = 'done' | 'current' | 'next';

const Step = ({ icon: Icon, label, state }: { icon: typeof Send; label: string; state: StepState }) => (
  <li className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center" aria-current={state === 'current' ? 'step' : undefined}>
    <span
      className={`flex size-8 items-center justify-center rounded-full border transition-colors duration-200 ${
        state === 'done'
          ? 'border-transparent bg-success text-white'
          : state === 'current'
            ? 'border-transparent bg-primary-600 text-white ring-4 ring-primary-500/20'
            : 'border-border bg-surface text-text-light'
      }`}
    >
      {state === 'done' ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : <Icon size={16} strokeWidth={2.4} aria-hidden="true" />}
    </span>
    <span className={`t-meta font-display font-semibold leading-tight ${state === 'next' ? 'text-text-muted' : 'text-text'}`}>{label}</span>
  </li>
);

const Connector = ({ filled }: { filled: boolean }) => (
  <li aria-hidden="true" className={`mt-4 h-0.5 w-6 shrink-0 rounded-full sm:w-10 ${filled ? 'bg-success/60' : 'bg-border'}`} />
);

export const HeadDecisionPanel = ({
  itemTitle,
  noun = 'ticket',
  raiser,
  assignee,
  departmentName,
  departments,
  canDecide,
  isApproving,
  isDeclining,
  onApprove,
  onDecline,
  children,
  approveLabel = 'Approve',
  approveDisabled = false,
  decideStepLabel,
  decideText,
  claim,
}: HeadDecisionPanelProps) => {
  const busy = isApproving || isDeclining || !!claim?.isClaiming;
  const mustClaim = !!claim && !claim.claimedBy;
  const showClaim = mustClaim && !!claim?.canClaim;
  const showDecide = canDecide && !mustClaim;
  const acting = showClaim || showDecide;
  const heading = showClaim
    ? `Claim this ${noun} to take charge`
    : acting
      ? claim ? 'Set the time and assign it' : `This ${noun} needs your decision`
      : claim?.claimedBy
        ? `${claim.claimedBy} claimed it and is assigning it`
        : (departments?.length ?? 0) > 1 ? 'Waiting for the department heads' : `Waiting for the ${departmentName ?? 'department'} head`;
  const raiserName = raiser ? raiser.firstName : 'Someone';
  const several = (departments?.length ?? 0) > 1;
  const where = several ? 'departments below' : departmentName ? `${departmentName} department` : 'your department';
  const waitingFor = departments?.filter((d) => !d.approved).map((d) => d.name) ?? [];

  return (
    <section
      aria-label="Department head decision"
      className="flex flex-col gap-4 rounded-xl border border-primary-500/30 bg-primary-500/5 p-3.5 sm:p-4"
    >
      <div className="flex items-start gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white"
          aria-hidden="true"
        >
          {showClaim ? <Hand size={20} strokeWidth={2.3} /> : acting ? <ShieldQuestion size={20} strokeWidth={2.3} /> : <Hourglass size={20} strokeWidth={2.3} />}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="t-section font-display font-bold leading-snug text-text">{heading}</h2>
          <p className="t-card font-medium leading-snug text-text-secondary">
            {acting
              ? decideText ?? `${raiserName} sent "${itemTitle}" to the ${where}. Nobody can start until ${several ? 'every head has approved it' : 'you approve it'}.`
              : several
                ? `Work starts once every head approves it${waitingFor.length ? `. Still waiting for ${waitingFor.join(', ')}` : ''}. If one declines, you will see the reason here.`
                : 'Work starts as soon as they approve it. If they decline, you will see their reason here.'}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <PersonPill person={raiser} empty="Unknown" />
        <ArrowRight size={16} className="hidden shrink-0 text-text-light sm:block" strokeWidth={2.5} aria-hidden="true" />
        <PersonPill person={assignee} empty="No person yet" />
      </div>

      {several && (
        <ul className="flex flex-col gap-1.5" aria-label="Department approvals">
          {departments!.map((d) => (
            <li key={d.name} className="flex items-center gap-2 rounded-lg border border-border/60 bg-surface px-2.5 py-1.5">
              <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-white ${d.approved ? 'bg-success' : 'bg-primary-600'}`} aria-hidden="true">
                {d.approved ? <Check size={12} strokeWidth={3} /> : <Hourglass size={12} strokeWidth={2.6} />}
              </span>
              <span className="min-w-0 flex-1 truncate t-card font-display font-semibold text-text">{d.name}{d.mine && !d.approved ? ' (you)' : ''}</span>
              <span className="shrink-0 t-meta font-medium text-text-muted">{d.approved ? `Approved${d.approverName ? ` by ${d.approverName}` : ''}` : 'Waiting'}</span>
            </li>
          ))}
        </ul>
      )}

      <ol className="flex items-start justify-center" aria-label={`Where this ${noun} is`}>
        <Step icon={Send} label="Sent" state="done" />
        <Connector filled />
        {claim ? (
          <>
            <Step icon={Hand} label="Head claims" state={mustClaim ? 'current' : 'done'} />
            <Connector filled={!mustClaim} />
            <Step icon={ShieldQuestion} label="Head assigns" state={mustClaim ? 'next' : 'current'} />
            <Connector filled={false} />
            <Step icon={UserCheck} label="Team claims" state="next" />
          </>
        ) : (
          <>
            <Step icon={ShieldQuestion} label={decideStepLabel ?? (several ? 'Heads approve' : 'Head approves')} state="current" />
            <Connector filled={false} />
            <Step icon={Play} label="Work starts" state="next" />
          </>
        )}
      </ol>

      {showDecide && children}

      {acting && (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end sm:gap-3">
          <Button
            variant="outline"
            onClick={() => { haptic('tap'); onDecline(); }}
            disabled={busy}
            isLoading={isDeclining}
            className="h-11 gap-1.5 border-danger/40 font-display font-semibold text-danger hover:border-danger hover:bg-danger/10 hover:text-danger sm:h-10"
          >
            <Ban size={16} aria-hidden="true" />
            Decline
          </Button>
          {showClaim ? (
            <Button
              variant="primary"
              onClick={() => { haptic('tap'); claim?.onClaim(); }}
              disabled={busy}
              isLoading={claim?.isClaiming}
              className="h-11 gap-1.5 font-display font-semibold sm:h-10"
            >
              <Hand size={16} aria-hidden="true" />
              Claim it
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={() => { haptic('tap'); onApprove(); }}
              disabled={busy || approveDisabled}
              isLoading={isApproving}
              className="h-11 gap-1.5 bg-success font-display font-semibold text-white hover:bg-success/90 hover:text-white sm:h-10"
            >
              <CircleCheck size={16} aria-hidden="true" />
              {approveLabel}
            </Button>
          )}
        </div>
      )}
    </section>
  );
};
