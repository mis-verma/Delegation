import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Collapse, LoadIn } from '../../../components';
import type { AdminUser } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import { OrgGroup } from '../directory/OrgGroup';
import { needsOwnHead } from '../../departments/departmentOptions';
import { ReportsTo } from '../../departments/ReportsTo';
import { buildTeams, type StoreTeams, type Team } from './teams';
import { fullName, peopleCount } from './userDisplay';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const PREVIEW = 6;
/** Small companies open every department at once; bigger ones start at the list of departments. */
const OPEN_UP_TO = 20;

type TeamPlace = { storeId: string | null };

interface PeopleRenderers {
  phone: boolean;
  renderCard: (user: AdminUser) => ReactNode;
  /** Phones list a team as compact rows: a full card per person is a long scroll. */
  renderRows: (users: AdminUser[], team: TeamPlace) => ReactNode;
}

interface UserTeamsProps extends PeopleRenderers {
  users: AdminUser[];
  /** Everyone, whatever the filters: whoever heads a department is named even when they are filtered out. */
  everyone: readonly AdminUser[];
  departments: readonly Department[];
  stores: readonly { id: string; name: string }[];
  /** While a search or filter is on, every match is in view without opening anything. */
  openAll: boolean;
}

/** Follows the page until the person opens or closes it themselves. What is inside is only drawn once it has been open. */
const useFold = (id: string, startOpen: boolean) => {
  const [choice, setChoice] = useKeptOnBack<boolean | null>(`fold:${id}`, null);
  const open = choice ?? startOpen;
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  return { open, drawn, toggle: () => setChoice(!open) };
};

const People = ({ people, place, phone, renderCard, renderRows }: PeopleRenderers & { people: AdminUser[]; place: TeamPlace }) => {
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, PREVIEW);
  if (people.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {/* Only the one on show is drawn: a long list drawn twice opens twice as slowly. */}
      {phone
        ? renderRows(shown, place)
        : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 min-[112rem]:grid-cols-4">{shown.map(renderCard)}</div>}
      {people.length > PREVIEW && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border/60 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:min-h-9"
        >
          {all ? 'Show fewer' : `Show ${people.length - shown.length} more`}
          <ChevronDown className={cn('size-4 transition-transform duration-150', all && 'rotate-180')} aria-hidden="true" />
        </button>
      )}
    </div>
  );
};

const HeadNote = ({ heads, optional }: { heads: AdminUser[]; optional: boolean }) =>
  heads.length === 0 && optional ? null : (
    <span className={cn('inline-flex min-w-0 items-center gap-1', heads.length === 0 && 'text-warning')}>
      <Crown className="size-3 shrink-0" aria-hidden="true" />
      <span className="sr-only">Head: </span>
      <span className="min-w-0 break-words">{heads.length > 0 ? heads.map(fullName).join(', ') : 'No head yet'}</span>
    </span>
  );

interface TeamSectionProps extends PeopleRenderers {
  team: Team;
  place: TeamPlace;
  startOpen: boolean;
  nested?: boolean;
}

/** A department with its people, then its sub-departments with theirs. */
const TeamSection = ({ team, place, startOpen, nested = false, ...renderers }: TeamSectionProps) => {
  const { department, people, heads, subs, headcount } = team;
  const { open, drawn, toggle } = useFold(department.id, startOpen);
  const panelId = useId();
  const Heading = nested ? 'h5' : 'h4';

  return (
    <section aria-label={department.name} className={cn('flex min-w-0 flex-col', nested && 'border-l-2 border-border')}>
      <Heading>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={panelId}
          className={cn(
            'flex min-h-14 w-full min-w-0 cursor-pointer items-center gap-3 px-3 py-2.5 text-left outline-none transition-colors duration-150 ease-out hover:bg-surface-hover/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50',
            nested ? 'rounded-r-lg' : 'sm:px-4',
          )}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="break-words t-card font-display font-bold leading-snug text-text">{department.shortName}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 t-meta font-normal text-text-muted">
              <span className="tabular-nums">{peopleCount(headcount)}{subs.length > 0 && ` · ${subs.length} ${subs.length === 1 ? 'sub-department' : 'sub-departments'}`}</span>
              <HeadNote heads={heads} optional={!needsOwnHead(department)} />
              <ReportsTo id={department.reportsToId} />
            </span>
          </span>
          <ChevronDown className={cn('size-4 shrink-0 text-text-muted transition-transform duration-200 ease-out', open && 'rotate-180')} aria-hidden="true" />
        </button>
      </Heading>
      <Collapse id={panelId} open={open}>
        {drawn && (
          <div className={cn('flex flex-col gap-3 pl-3', nested ? 'pb-1' : 'pb-3 pr-3 sm:px-4 sm:pb-4')}>
            <People people={people} place={place} {...renderers} />
            {subs.map((sub) => <TeamSection key={sub.department.id} nested team={sub} place={place} startOpen={startOpen} {...renderers} />)}
          </div>
        )}
      </Collapse>
    </section>
  );
};

const teamsNote = ({ headcount, teams }: StoreTeams) =>
  teams.length === 0 ? peopleCount(headcount) : `${peopleCount(headcount)} in ${teams.length} ${teams.length === 1 ? 'department' : 'departments'}`;

const StoreSection = ({ store, startOpen, ...renderers }: PeopleRenderers & { store: StoreTeams; startOpen: boolean }) => {
  const { open, drawn, toggle } = useFold(`store:${store.storeId}`, true);
  const panelId = useId();
  const place = { storeId: store.storeId };
  return (
    <OrgGroup storeId={store.storeId} title={store.name} note={teamsNote(store)} fold={{ open, controls: panelId, onToggle: toggle }}>
      <Collapse id={panelId} open={open}>
        {drawn && (
          <div className="flex flex-col divide-y divide-border/60">
            {store.teams.map((team) => <TeamSection key={team.department.id} team={team} place={place} startOpen={startOpen} {...renderers} />)}
            {store.loose.length > 0 && (
              <section aria-label={`No department in ${store.name}`} className="flex flex-col gap-3 p-3 sm:p-4">
                <p className="t-meta text-text-muted"><span className="font-semibold text-warning">No department yet.</span> Edit them to pick one.</p>
                <People people={store.loose} place={place} {...renderers} />
              </section>
            )}
          </div>
        )}
      </Collapse>
    </OrgGroup>
  );
};

/** Everyone in their place: store, department, sub-department. */
export const UserTeams = ({ users, everyone, departments, stores, openAll, ...renderers }: UserTeamsProps) => {
  const teams = useMemo(() => buildTeams(users, departments, stores, everyone), [users, departments, stores, everyone]);
  const startOpen = openAll || users.length <= OPEN_UP_TO;
  return (
    <LoadIn className="flex flex-col gap-3">
      {teams.stores.map((store) => <StoreSection key={store.storeId ?? 'company'} store={store} startOpen={startOpen} {...renderers} />)}
      {teams.unplaced.length > 0 && (
        <OrgGroup storeId={null} muted title="No store or department" note={`${peopleCount(teams.unplaced.length)}. Place them so their work counts with a team.`}>
          <div className="p-3 sm:p-4">
            <People people={teams.unplaced} place={{ storeId: null }} {...renderers} />
          </div>
        </OrgGroup>
      )}
    </LoadIn>
  );
};
