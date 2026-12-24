import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { LoadIn } from '../../../components';
import type { AdminUser } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import { OrgGroup } from '../directory/OrgGroup';
import { buildTeams } from './teams';
import { fullName, peopleCount } from './userDisplay';

const PREVIEW = 6;

type TeamPlace = { storeId: string | null };

interface TeamRenderers {
  renderCard: (user: AdminUser) => ReactNode;
  /** Phones list a team as compact rows: a full card per person is a long scroll. */
  renderRows: (users: AdminUser[], team: TeamPlace) => ReactNode;
}

interface UserTeamsProps extends TeamRenderers {
  users: AdminUser[];
  departments: readonly Department[];
  stores: readonly { id: string; name: string }[];
}

interface TeamSectionProps extends TeamRenderers {
  people: AdminUser[];
  place: TeamPlace;
  heading?: { name: string; heads: AdminUser[]; headOptional: boolean };
}

const TeamSection = ({ people, place, heading, renderCard, renderRows }: TeamSectionProps) => {
  const [open, setOpen] = useState(false);
  const shown = open ? people : people.slice(0, PREVIEW);
  const active = people.filter((p) => p.isActive).length;

  return (
    <section aria-label={heading?.name} className="flex flex-col gap-3 p-3 sm:p-4">
      {heading && (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
          <h4 className="min-w-0 break-words t-card font-display font-bold text-text">{heading.name}</h4>
          <span className="t-meta tabular-nums text-text-muted">
            {active === people.length ? peopleCount(people.length) : `${active} of ${people.length} active`}
          </span>
          {(heading.heads.length > 0 || !heading.headOptional) && (
            <span className={cn('inline-flex min-w-0 items-center gap-1 t-meta', heading.heads.length > 0 ? 'text-text-muted' : 'text-warning')}>
              <Crown className="size-3 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{heading.heads.length > 0 ? heading.heads.map(fullName).join(', ') : 'No head yet'}</span>
            </span>
          )}
        </div>
      )}
      <div className="sm:hidden">{renderRows(shown, place)}</div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-3 min-[112rem]:grid-cols-4">{shown.map(renderCard)}</div>
      {people.length > PREVIEW && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border/60 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 hover:border-border-hover hover:text-text focus-visible:ring-2 focus-visible:ring-primary-500/40 pointer-fine:min-h-9"
        >
          {open ? 'Show fewer' : `Show ${people.length - shown.length} more`}
          <ChevronDown className={cn('size-4 transition-transform duration-150', open && 'rotate-180')} aria-hidden="true" />
        </button>
      )}
    </section>
  );
};

export const UserTeams = ({ users, departments, stores, ...renderers }: UserTeamsProps) => {
  const teams = useMemo(() => buildTeams(users, departments, stores), [users, departments, stores]);
  return (
    <LoadIn className="flex flex-col gap-3">
      {teams.stores.map(({ storeId, name, teams: own, headcount }) => (
        <OrgGroup
          key={storeId ?? 'company'}
          storeId={storeId}
          title={name}
          note={`${peopleCount(headcount)} in ${own.length} ${own.length === 1 ? 'department' : 'departments'}`}
        >
          <div className="flex flex-col divide-y divide-border/60">
            {own.map(({ department, people, heads }) => (
              <TeamSection
                key={department.id}
                people={people}
                place={{ storeId }}
                heading={{ name: department.shortName, heads, headOptional: !!department.headOptional }}
                {...renderers}
              />
            ))}
          </div>
        </OrgGroup>
      ))}
      {teams.unplaced.length > 0 && (
        <OrgGroup storeId={null} muted title="No department" note={`${peopleCount(teams.unplaced.length)}. Place them so their work counts with a team.`}>
          <TeamSection people={teams.unplaced} place={{ storeId: null }} {...renderers} />
        </OrgGroup>
      )}
    </LoadIn>
  );
};
