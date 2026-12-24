import { memo } from 'react';
import { Link } from 'react-router';
import { Building2, Clock, Mail, MapPinOff, Phone, Smartphone } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, BadgeBandLabel, IdBadge, IdBadgeSkeleton, PresenceChip, badgeTone } from '../../../components';
import type { AdminUser } from '../../../api/admin';
import { ROLE_META, isDepartmentHead } from '../roleBadge';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { formatRelativeTime } from '../../dashboard/dashboardDisplay';
import { UserActionsMenu, type UserActionHandlers } from './UserActionsMenu';
import type { ExplorerRow } from '../../../api/scores';
import { ScoreStrip } from '../directory/orgScores';
import { scoresHref } from '../directory/orgScoreData';
import { BadgeFact, DepartmentHeadChip, RolePill } from './UserBits';
import { deactivatedLabel, fullName } from './userDisplay';
import { getAppLink, shareAppLink } from '../../../lib/installPrompt';
import { useCustomRoleNames } from '../customRoles/useCustomRoleNames';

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

const CONTACT_BUTTON =
  'relative z-10 inline-flex items-center justify-center size-8 pointer-coarse:size-11 rounded-full text-text-muted bg-surface-hover/70 hover:bg-primary-500/10 hover:text-primary-700 dark:hover:text-primary-300 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/50';

const whatsAppAppLink = (phone: string, firstName: string) => {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  const text = `Hi ${firstName}, install the KaryaOS app here: ${getAppLink()}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
};

const UserCardComponent = ({
  user, departmentName, storeName, online, presenceText, busy, isSelf, score, scoreWindow, ...actions
}: UserCardProps) => {
  const name = fullName(user);
  const muted = !user.isActive;
  const tone = badgeTone(departmentName ? user.departmentId : null);
  const customRoleNames = useCustomRoleNames();

  return (
    <IdBadge
      tone={tone}
      muted={muted}
      busy={busy}
      band={user.departmentId && departmentName ? (
        <Link
          viewTransition
          to={scoresHref('department', user.departmentId, departmentName, scoreWindow.from, scoreWindow.to)}
          aria-label={`Open ${departmentName}'s scores`}
          className="relative z-10 flex min-h-9 min-w-0 items-center rounded-md outline-none transition-opacity duration-150 hover:opacity-75 focus-visible:ring-2 focus-visible:ring-primary-500/40"
        >
          <BadgeBandLabel icon={<Building2 />} label={departmentName} />
        </Link>
      ) : (
        <BadgeBandLabel icon={<MapPinOff />} label="No department" />
      )}
      actions={<UserActionsMenu user={user} isBusy={busy} isSelf={isSelf} {...actions} />}
      lead={<Avatar name={name} src={resolveAvatarUrl(user.avatarUrl)} size="lg" online={online} className={cn('size-14 text-base', tone.solid)} />}
      aside={<PresenceChip compact online={online} text={presenceText} deactivated={!user.isActive} deactivatedLabel={deactivatedLabel(user)} />}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="min-w-0">
          <button
            type="button"
            onClick={() => actions.onEdit(user)}
            title={name}
            className={cn(
              'text-left t-card font-display font-bold tracking-tight line-clamp-2 leading-snug break-words max-w-full cursor-pointer outline-none transition-colors duration-150',
              'after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary-500/50',
              user.isActive ? 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-400' : 'text-text-muted',
            )}
          >
            {name}
          </button>
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <RolePill role={user.role} label={(user.customRoleId && customRoleNames.get(user.customRoleId)) || ROLE_META[user.role].label} />
          {isDepartmentHead(user.role) && <DepartmentHeadChip />}
        </div>
        <p className="truncate t-meta font-display text-text-muted max-sm:hidden" title={user.email}>{user.email}</p>
      </div>

      <dl className="grid grid-cols-2 divide-x divide-border/60 rounded-xl bg-surface-hover/50 py-2 dark:bg-surface-hover/30">
        <BadgeFact label="Employee ID" value={user.employeeId} missing="Not given" mono />
        <BadgeFact label="Store" value={storeName} missing="No store" />
      </dl>

      <ScoreStrip kind="person" id={user.id} name={name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />

      <div className="flex items-center justify-between gap-3 pt-3 mt-auto border-t border-border/60">
        <div className="flex flex-col gap-0.5 min-w-0 t-meta font-display font-medium text-text-light">
          {user.phone && (
            <span className="inline-flex items-center gap-1 text-text-muted tabular-nums truncate">
              <Phone className="size-3 shrink-0" aria-hidden />
              {user.phone}
            </span>
          )}
          <span className="inline-flex items-center gap-1" title={new Date(user.createdAt).toLocaleDateString()}>
            <Clock className="size-3 shrink-0" aria-hidden />
            Joined {formatRelativeTime(user.createdAt)}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {user.isActive && (user.phone ? (
            <a href={whatsAppAppLink(user.phone, user.firstName)} target="_blank" rel="noopener noreferrer" className={CONTACT_BUTTON} aria-label={`Send the app link to ${name} on WhatsApp`} title="Send app link">
              <Smartphone className="size-4" aria-hidden />
            </a>
          ) : (
            <button type="button" onClick={() => void shareAppLink()} className={CONTACT_BUTTON} aria-label={`Share the app link with ${name}`} title="Share app link">
              <Smartphone className="size-4" aria-hidden />
            </button>
          ))}
          {user.phone && (
            <a href={`tel:${user.phone}`} className={CONTACT_BUTTON} aria-label={`Call ${name}`} title="Call">
              <Phone className="size-4" aria-hidden />
            </a>
          )}
          <a href={`mailto:${user.email}`} className={CONTACT_BUTTON} aria-label={`Email ${name}`} title="Email">
            <Mail className="size-4" aria-hidden />
          </a>
        </div>
      </div>
    </IdBadge>
  );
};

export const UserCard = memo(UserCardComponent);

export const UserCardSkeleton = () => <IdBadgeSkeleton lines={2} />;
