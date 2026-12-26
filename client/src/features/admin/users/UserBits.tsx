import { BriefcaseBusiness, Crown } from 'lucide-react';
import { IconChip } from '../../../components/iconChip';
import { useOccupationNames } from '../department/useOccupationNames';

/** What the person does, like Cashier. Nothing when it is not set. */
export const OccupationTag = ({ id }: { id: string | null | undefined }) => {
  const name = useOccupationNames().get(id ?? '');
  return name ? (
    <span className="inline-flex min-w-0 items-center gap-1 t-meta font-display font-semibold text-text-secondary">
      <BriefcaseBusiness className="size-3.5 shrink-0 text-text-muted" aria-hidden />
      <span className="sr-only">Occupation: </span>
      <span className="min-w-0 break-words">{name}</span>
    </span>
  ) : null;
};

/** Phones, and cards that ask for it, show the crown alone so the badge row stays on one line. */
export const DepartmentHeadChip = ({ compact = false }: { compact?: boolean }) => (
  <IconChip
    icon={Crown}
    tone="bg-gold-deep"
    label="Department head"
    title="Department head"
    iconOnlyOnMobile
    className={compact ? 'shrink-0 gap-0 border-0 bg-transparent p-0' : 'shrink-0'}
    labelClassName={compact ? 'sr-only' : undefined}
  />
);
