import { memo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Building2, Clock, IdCard, Mail, Phone, Share2, Store, UserX, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, Skeleton, badgeTone } from '../../../components';
import type { AdminUser } from '../../../api/admin';
import type { ExplorerRow } from '../../../api/scores';
import { getAppLink, shareAppLink } from '../../../lib/installPrompt';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { useCustomRoleNames } from '../customRoles/useCustomRoleNames';
import { ScoreLine } from '../directory/orgScores';
import { scoresHref } from '../directory/orgScoreData';
import { ROLE_META, isDepartmentHead } from '../roleBadge';
import { UserActionsMenu, type UserActionHandlers } from './UserActionsMenu';
import { DepartmentHeadChip, RolePill } from './UserBits';
import { deactivatedLabel, fullName } from './userDisplay';

interface UserCardProps extends UserActionHandlers {
  user: AdminUser;
  departmentName?: string;
  storeName?: string;
  online?: boolean;
  presenceText: string;
  busy: boolean;
  isSelf: boolean;
  score: ExplorerRow | null | undefined;
  scoreWindow: { from: string; to: string; failed: boolean };
}

// Cards far down a long list are skipped until they come near the screen, so scrolling stays smooth with hundreds of people.
const CARD = 'relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface [content-visibility:auto] [contain-intrinsic-size:auto_15rem]';

const ACTION =
  'relative z-10 flex h-11 min-w-0 items-center justify-center gap-1.5 px-2 t-meta font-display font-semibold text-text-secondary outline-none transition-colors duration-150 cursor-pointer hover:bg-surface-hover hover:text-text active:bg-surface-active focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-text-muted';

const whatsAppAppLink = (phone: string, firstName: string) => {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  const text = `Hi ${firstName}, install the KaryaOS app here: ${getAppLink()}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
};

const Fact = ({ icon: Icon, name, children, quiet = false, className }: { icon: LucideIcon; name: string; children: ReactNode; quiet?: boolean; className?: string }) => (
  <div className="flex min-w-0 items-center gap-1.5">
    <dt className="shrink-0">
      <Icon className="size-4 text-text-muted" aria-hidden />
      <span className="sr-only">{name}</span>
    </dt>
    <dd className={cn('min-w-0 truncate t-meta font-display font-medium', quiet ? 'text-text-light' : 'text-text-secondary', className)}>{children}</dd>
  </div>
);

const UserCardComponent = ({
  user, departmentName, storeName, online, presenceText, busy, isSelf, score, scoreWindow, ...actions
}: UserCardProps) => {
  const name = fullName(user);
  const customRoleNames = useCustomRoleNames();
  const inDepartment = !!user.departmentId && !!departmentName;
  const roleLabel = (user.customRoleId && customRoleNames.get(user.customRoleId)) || ROLE_META[user.role].label;

  return (
    <article className={cn(CARD, 'group transition-[border-color,opacity] duration-150 ease-out hover:border-border-hover', busy && 'pointer-events-none opacity-60')}>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <Avatar
            name={name}
            src={resolveAvatarUrl(user.avatarUrl)}
            size="lg"
            online={user.isActive ? online : undefined}
            className={user.isActive ? badgeTone(inDepartment ? user.departmentId : null).solid : 'bg-text-muted grayscale'}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h3 className="min-w-0">
              <button
                type="button"
                onClick={() => actions.onEdit(user)}
                className={cn(
                  'line-clamp-2 max-w-full cursor-pointer break-words text-left t-card font-display font-bold leading-snug tracking-tight outline-none transition-colors duration-150',
                  'after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary-500/50',
                  user.isActive ? 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-300' : 'text-text-muted',
                )}
              >
                {name}
              </button>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <RolePill role={user.role} label={roleLabel} />
              {isDepartmentHead(user.role) && <DepartmentHeadChip compact />}
            </div>
          </div>
          <div className="-mr-2 -mt-1.5 shrink-0">
            <UserActionsMenu user={user} isBusy={busy} isSelf={isSelf} {...actions} />
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          <Fact icon={Building2} name="Department" quiet={!inDepartment}>
            {user.departmentId && departmentName ? (
              <Link
                viewTransition
                to={scoresHref('department', user.departmentId, departmentName, scoreWindow.from, scoreWindow.to)}
                title={`Open ${departmentName}'s scores`}
                className="relative z-10 rounded-sm outline-none transition-colors duration-150 hover:text-primary-600 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500/50 dark:hover:text-primary-300"
              >
                {departmentName}
              </Link>
            ) : 'No department'}
          </Fact>
          <Fact icon={Store} name="Store" quiet={!storeName}>{storeName ?? 'No store'}</Fact>
          <Fact icon={IdCard} name="Employee ID" quiet={!user.employeeId} className="tabular-nums">{user.employeeId || 'No ID'}</Fact>
          {user.isActive
            ? <Fact icon={Clock} name="Last active" className={online ? 'text-success-strong dark:text-success' : undefined}>{online ? 'Online now' : presenceText || 'Not signed in yet'}</Fact>
            : <Fact icon={UserX} name="Status">{deactivatedLabel(user)}</Fact>}
        </dl>

        <div className="mt-auto flex min-h-11 items-center">
          <ScoreLine kind="person" id={user.id} name={name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />
        </div>
      </div>

      <div className="grid grid-cols-[1.35fr_1fr_1fr] divide-x divide-border border-t border-border">
        {user.phone ? (
          <a href={`tel:${user.phone}`} className={ACTION} aria-label={`Call ${name} on ${user.phone}`}>
            <Phone aria-hidden />
            <span className="truncate tabular-nums">{user.phone}</span>
          </a>
        ) : (
          <span className="flex h-11 items-center justify-center gap-1.5 t-meta font-display font-medium text-text-light">
            <Phone className="size-4" aria-hidden />
            No phone
          </span>
        )}
        <a href={`mailto:${user.email}`} className={ACTION} aria-label={`Email ${name}`} title={user.email}>
          <Mail aria-hidden />
          Email
        </a>
        {user.isActive && user.phone ? (
          <a href={whatsAppAppLink(user.phone, user.firstName)} target="_blank" rel="noopener noreferrer" className={ACTION} aria-label={`Send the app link to ${name} on WhatsApp`} title="Send the app link on WhatsApp">
            <Share2 aria-hidden />
            App
          </a>
        ) : (
          <button type="button" onClick={() => void shareAppLink()} className={ACTION} aria-label={`Share the app link with ${name}`} title="Share the app link">
            <Share2 aria-hidden />
            App
          </button>
        )}
      </div>
    </article>
  );
};

export const UserCard = memo(UserCardComponent);

/** The same height as a finished card, so nothing jumps when people arrive. */
export const UserCardSkeleton = () => (
  <div className={CARD} aria-hidden>
    <div className="flex flex-1 flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <Skeleton className="size-12 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-4" />)}
      </div>
      <Skeleton className="h-11" />
    </div>
    <div className="h-11 border-t border-border" />
  </div>
);
