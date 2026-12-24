import { ROLE_LOOK, badgeTone, type BadgeTone, type RadioCardOption } from '../../../components';
import type { Role } from '../../../api/auth';
import { ROLE_META } from '../roleBadge';

/** A role's badge: a band picked from the role, with the role's own colour on the tile. */
export const roleBadgeTone = (role: Role): BadgeTone => ({ band: badgeTone(role).band, solid: ROLE_LOOK[role].tone });

/** How far a role sees, in a few words. */
export const REACH_LABEL = { own: 'Sees own work', department: 'Sees their team', all: 'Sees everyone' } as const;

/** A role as a radio card; the one-liner is how far it sees, the full meaning shows under the group. */
export const roleRadioOption = (role: Role): RadioCardOption<Role> => ({
  value: role,
  label: ROLE_META[role].label,
  description: REACH_LABEL[ROLE_META[role].scope],
  icon: ROLE_LOOK[role].icon,
  tone: ROLE_LOOK[role].tone,
});
