import { memo, type ReactNode } from 'react';
import { Building2, ChevronDown, Network, Store, TriangleAlert, UserX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, ColorIconTile, RoleChip, StatePill } from '../../../components';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { OccupationTag } from '../users/UserBits';
import { useCustomRoleNames } from '../customRoles/useCustomRoleNames';
import { WHOLE_COMPANY, needsOwnHead } from '../../departments/departmentOptions';
import { ReportsTo } from '../../departments/ReportsTo';
import { fullName, isDepartmentHead } from './orgStructureDisplay';
import type { DepartmentBranch, PersonNode, StoreBranch } from './peopleTree';
import './orgChart.css';

export type ChartEntry =
  | { kind: 'org'; key: string; name: string; storeCount: number; people: number; children: ChartEntry[] }
  | { kind: 'store'; key: string; branch: StoreBranch; children: ChartEntry[] }
  | { kind: 'dept'; key: string; branch: DepartmentBranch; head: PersonNode | null; children: ChartEntry[] }
  | { kind: 'loose'; key: string; count: number; children: ChartEntry[] }
  | { kind: 'person'; key: string; node: PersonNode; children: ChartEntry[] };

export interface ChartContext {
  isOpen: (key: string) => boolean;
  onToggle: (key: string) => void;
  onOpenPerson: (userId: string) => void;
  matches: ReadonlySet<string>;
  online: ReadonlySet<string>;
  onlineIn: (entry: ChartEntry) => number;
  /** Phones: one column with side branches instead of a wide top-down chart. */
  vertical: boolean;
}

/** Every node is the same width so stacked teams line up in clean columns. */
const NODE = 'oc-node relative flex w-52 flex-col gap-2 rounded-xl border bg-surface p-3 text-left';
const NODE_BUTTON = 'cursor-pointer outline-none transition-[border-color,transform] duration-150 ease-out hover:border-border-hover focus-visible:ring-2 focus-visible:ring-primary-500/40 active:scale-[0.985]';

const Meta = ({ children }: { children: ReactNode }) => (
  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 t-meta font-display text-text-muted tabular-nums">{children}</span>
);

const OnlineMeta = ({ count }: { count: number }) =>
  count > 0 ? (
    <span className="flex items-center gap-1 font-semibold text-success">
      <span className="live-dot size-1.5 rounded-full bg-success" aria-hidden />
      {count} online
    </span>
  ) : null;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const titleOf = (entry: ChartEntry): string => {
  switch (entry.kind) {
    case 'org': return entry.name;
    case 'store': return entry.branch.store?.name ?? WHOLE_COMPANY;
    case 'dept': return entry.branch.department.name;
    case 'loose': return 'Not in a department';
    case 'person': return fullName(entry.node.user);
  }
};

const Toggle = ({ entry, open, onToggle }: { entry: ChartEntry; open: boolean; onToggle: () => void }) => (
  <button
    type="button"
    onClick={(e) => { e.stopPropagation(); onToggle(); }}
    aria-expanded={open}
    aria-label={`${open ? 'Hide' : 'Show'} the ${entry.children.length} under ${titleOf(entry)}`}
    className={cn(
      'absolute -bottom-3 left-1/2 z-10 flex h-6 min-w-6 -translate-x-1/2 cursor-pointer items-center justify-center gap-0.5 rounded-full border px-1.5 t-meta font-display font-bold tabular-nums outline-none',
      'transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-primary-500/50',
      "after:absolute after:-inset-x-2 after:-inset-y-2.5 after:content-[''] pointer-coarse:after:-inset-x-3",
      open
        ? 'border-border-hover bg-surface text-text-secondary hover:border-primary-500 hover:text-text'
        : 'border-primary-600 bg-primary-600 text-white hover:bg-primary-700 dark:border-primary-500 dark:bg-primary-500',
    )}
  >
    {!open && entry.children.length}
    <ChevronDown className={cn('size-4 transition-transform duration-150 ease-out', open && 'rotate-180')} aria-hidden />
  </button>
);

const OrgCard = ({ entry, ctx }: { entry: Extract<ChartEntry, { kind: 'org' }>; ctx: ChartContext }) => (
  <button type="button" onClick={() => ctx.onToggle(entry.key)} className={cn(NODE, NODE_BUTTON, 'stat-navy border-transparent hover:border-transparent')}>
    <span className="flex items-center gap-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
        <Network className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 line-clamp-2 break-words t-card font-display font-bold leading-snug">{entry.name}</span>
    </span>
    <span className="flex flex-wrap items-center gap-x-1.5 t-meta font-display text-white/80 tabular-nums">
      {plural(entry.storeCount, 'store', 'stores')} · {plural(entry.people, 'person', 'people')}
    </span>
  </button>
);

const StoreCard = ({ entry, ctx }: { entry: Extract<ChartEntry, { kind: 'store' }>; ctx: ChartContext }) => {
  const { store, departments, headcount } = entry.branch;
  const name = store?.name ?? WHOLE_COMPANY;
  return (
    <button type="button" onClick={() => ctx.onToggle(entry.key)} className={cn(NODE, NODE_BUTTON, 'border-border')}>
      <span className="flex items-center gap-2">
        <ColorIconTile icon={store ? Store : Building2} name={name} size="sm" />
        <span className="min-w-0 flex-1 line-clamp-2 break-words t-card font-display font-bold leading-snug text-text">{name}</span>
      </span>
      <Meta>
        <span>{plural(departments.length, 'team', 'teams')} · {plural(headcount, 'person', 'people')}</span>
        <OnlineMeta count={ctx.onlineIn(entry)} />
      </Meta>
    </button>
  );
};

const DeptCard = ({ entry, ctx }: { entry: Extract<ChartEntry, { kind: 'dept' }>; ctx: ChartContext }) => {
  const { department, subs, headcount } = entry.branch;
  const head = entry.head?.user;
  const needsHead = !head && needsOwnHead(department);
  const body = (
    <>
      <span className="flex items-center gap-2">
        <ColorIconTile icon={Building2} name={department.name} size="sm" />
        <span className="min-w-0 flex-1 line-clamp-2 break-words t-card font-display font-bold leading-snug text-text">{department.shortName}</span>
      </span>
      {head ? (
        <span className="flex min-w-0 items-center gap-1.5">
          <Avatar name={fullName(head)} src={resolveAvatarUrl(head.avatarUrl)} size="xs" />
          <span className="min-w-0 flex-1 truncate t-meta font-display font-semibold text-text-secondary">{fullName(head)}</span>
        </span>
      ) : needsHead ? (
        <span className="flex items-center gap-1.5 t-meta font-display font-semibold text-warning">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          No head yet
        </span>
      ) : null}
      <ReportsTo id={department.reportsToId} className="t-meta font-display text-text-muted" />
      <Meta>
        <span>{subs.length > 0 && `${plural(subs.length, 'sub-department', 'sub-departments')} · `}{plural(headcount, 'person', 'people')}</span>
        <OnlineMeta count={ctx.onlineIn(entry)} />
      </Meta>
    </>
  );
  return entry.children.length > 0 ? (
    <button type="button" onClick={() => ctx.onToggle(entry.key)} className={cn(NODE, NODE_BUTTON, 'border-border')}>{body}</button>
  ) : (
    <div className={cn(NODE, 'border-border')}>
      {body}
      <span className="t-meta font-display text-text-muted">Nobody here yet</span>
    </div>
  );
};

const LooseCard = ({ entry, ctx }: { entry: Extract<ChartEntry, { kind: 'loose' }>; ctx: ChartContext }) => (
  <button type="button" onClick={() => ctx.onToggle(entry.key)} className={cn(NODE, NODE_BUTTON, 'border-warning/40 bg-warning/5')}>
    <span className="flex items-center gap-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-alert text-white"><UserX className="size-4" aria-hidden /></span>
      <span className="min-w-0 flex-1 t-card font-display font-bold leading-snug text-text">Not in a department</span>
    </span>
    <Meta>{plural(entry.count, 'person', 'people')} to place</Meta>
  </button>
);

const PersonCard = ({ entry, ctx }: { entry: Extract<ChartEntry, { kind: 'person' }>; ctx: ChartContext }) => {
  const { user } = entry.node;
  const customRoleNames = useCustomRoleNames();
  const name = fullName(user);
  const matched = ctx.matches.has(user.id);
  return (
    <button
      type="button"
      id={`org-node-${user.id}`}
      onClick={() => ctx.onOpenPerson(user.id)}
      aria-label={`Open ${name}`}
      className={cn(
        NODE, NODE_BUTTON, 'flex-row items-center gap-3',
        matched ? 'border-primary-500 ring-2 ring-primary-500/30' : 'border-border',
        !user.isActive && 'bg-surface-hover/60',
      )}
    >
      <Avatar name={name} src={resolveAvatarUrl(user.avatarUrl)} size="md" online={ctx.online.has(user.id)} className={cn(!user.isActive && 'opacity-60')} />
      <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className={cn('line-clamp-2 break-words t-card font-display font-bold leading-snug', user.isActive ? 'text-text' : 'text-text-secondary')}>{name}</span>
        <span className="flex flex-wrap items-center gap-1">
          <RoleChip role={user.role} label={user.customRoleId ? customRoleNames.get(user.customRoleId) : undefined} compact />
          {isDepartmentHead(user) && <span className="t-meta font-display font-semibold text-primary-700 dark:text-primary-300">Head</span>}
          {!user.isActive && <StatePill tone="off" label="Deactivated" />}
          <OccupationTag id={user.occupationId} />
        </span>
      </span>
    </button>
  );
};

const NodeCard = ({ entry, ctx }: { entry: ChartEntry; ctx: ChartContext }) => {
  switch (entry.kind) {
    case 'org': return <OrgCard entry={entry} ctx={ctx} />;
    case 'store': return <StoreCard entry={entry} ctx={ctx} />;
    case 'dept': return <DeptCard entry={entry} ctx={ctx} />;
    case 'loose': return <LooseCard entry={entry} ctx={ctx} />;
    case 'person': return <PersonCard entry={entry} ctx={ctx} />;
  }
};

/** A group of 3+ nodes with nothing open under them stacks in two columns instead of one long row. */
const STACK_FROM = 3;

const Branch = memo(({ entry, ctx }: { entry: ChartEntry; ctx: ChartContext }) => {
  const hasChildren = entry.children.length > 0;
  const open = hasChildren && ctx.isOpen(entry.key);
  const stacked = open && !ctx.vertical && entry.children.length >= STACK_FROM && entry.children.every((c) => c.children.length === 0 || !ctx.isOpen(c.key));
  return (
    <li>
      <div className="relative">
        <NodeCard entry={entry} ctx={ctx} />
        {hasChildren && <Toggle entry={entry} open={open} onToggle={() => ctx.onToggle(entry.key)} />}
      </div>
      {open && (
        <ul className={cn(stacked && 'oc-stack')} aria-label={`Under ${titleOf(entry)}`}>
          {entry.children.map((child) => <Branch key={child.key} entry={child} ctx={ctx} />)}
        </ul>
      )}
    </li>
  );
});
Branch.displayName = 'Branch';

export const OrgChart = ({ root, ctx }: { root: ChartEntry; ctx: ChartContext }) => (
  <div className={ctx.vertical ? 'oc-vtree' : 'oc-chart'}>
    <ul aria-label="Organization chart">
      <Branch entry={root} ctx={ctx} />
    </ul>
  </div>
);
