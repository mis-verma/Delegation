import { memo } from 'react';
import { Link } from 'react-router';
import { Building2, Clock, IdCard, Mail, Phone, Share2, Store, UserX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, CardFact, CardFacts, CompactCard, CompactCardSkeleton, COMPACT_CARD_ACTION, COMPACT_CARD_TITLE, badgeTone } from '../../../components';
import type { AdminUser } from '../../../api/admin';
import type { ExplorerRow } from '../../../api/scores';
import { shareAppLink } from '../../../lib/installPrompt';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import { useCustomRoleNames } from '../customRoles/useCustomRoleNames';
import { ScoreDial, ScoreLine } from '../directory/orgScores';
import { scoresHref } from '../directory/orgScoreData';
import { ROLE_META, isDepartmentHead } from '../roleBadge';
import { UserActionsMenu, type UserActionHandlers } from './UserActionsMenu';
import { useOccupationNames } from '../department/useOccupationNames';
import { RoleChip } from '../../../components/roleChip';
import { DepartmentHeadChip, OccupationTag } from './UserBits';
import { deactivatedLabel, fullName, whatsAppAppLink } from './userDisplay';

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

const UserCardComponent = ({
  user, departmentName, storeName, online, presenceText, busy, isSelf, score, scoreWindow, ...actions
}: UserCardProps) => {
  const name = fullName(user);
  const customRoleNames = useCustomRoleNames();
  const occupation = useOccupationNames().get(user.occupationId ?? '');
  const inDepartment = !!user.departmentId && !!departmentName;
  const roleLabel = (user.customRoleId && customRoleNames.get(user.customRoleId)) || ROLE_META[user.role].label;

  return (
    <CompactCard
      busy={busy}
      lead={
        <Avatar
          name={name}
          src={resolveAvatarUrl(user.avatarUrl)}
          size="lg"
          online={user.isActive ? online : undefined}
          className={user.isActive ? badgeTone(inDepartment ? user.departmentId : null).solid : 'bg-text-muted grayscale'}
        />
      }
      title={
        <button
          type="button"
          onClick={() => actions.onEdit(user)}
          className={cn(COMPACT_CARD_TITLE, user.isActive ? 'text-text group-hover:text-primary-600 dark:group-hover:text-primary-300' : 'text-text-muted')}
        >
          {name}
        </button>
      }
      tags={
        <>
          <RoleChip role={user.role} label={roleLabel} />
          {isDepartmentHead(user.role) && <DepartmentHeadChip compact />}
          <OccupationTag id={user.occupationId} />
        </>
      }
      phoneLine={[occupation ?? roleLabel, user.isActive ? (inDepartment ? departmentName : 'No department') : 'Deactivated', storeName]}
      phoneAside={<ScoreDial kind="person" id={user.id} name={name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />}
      menu={<UserActionsMenu user={user} isBusy={busy} isSelf={isSelf} {...actions} />}
      footer={(
        <div className="grid grid-cols-[1.35fr_1fr_1fr] divide-x divide-border">
        {user.phone ? (
          <a href={`tel:${user.phone}`} className={COMPACT_CARD_ACTION} aria-label={`Call ${name} on ${user.phone}`}>
            <Phone aria-hidden />
            <span className="truncate tabular-nums">{user.phone}</span>
          </a>
        ) : (
          <span className="flex h-11 items-center justify-center gap-1.5 t-meta font-display font-medium text-text-light">
            <Phone className="size-4" aria-hidden />
            No phone
          </span>
        )}
        <a href={`mailto:${user.email}`} className={COMPACT_CARD_ACTION} aria-label={`Email ${name}`} title={user.email}>
          <Mail aria-hidden />
          Email
        </a>
        {user.isActive && user.phone ? (
          <a href={whatsAppAppLink(user.phone, user.firstName)} target="_blank" rel="noopener noreferrer" className={COMPACT_CARD_ACTION} aria-label={`Send the app link to ${name} on WhatsApp`} title="Send the app link on WhatsApp">
            <Share2 aria-hidden />
            App
          </a>
        ) : (
          <button type="button" onClick={() => void shareAppLink()} className={COMPACT_CARD_ACTION} aria-label={`Share the app link with ${name}`} title="Share the app link">
            <Share2 aria-hidden />
            App
          </button>
        )}
      </div>
      )}
    >
        <CardFacts>
          <CardFact icon={Building2} name="Department" quiet={!inDepartment}>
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
          </CardFact>
          <CardFact icon={Store} name="Store" quiet={!storeName}>{storeName ?? 'No store'}</CardFact>
          <CardFact icon={IdCard} name="Employee ID" quiet={!user.employeeId} className="tabular-nums">{user.employeeId || 'No ID'}</CardFact>
          {user.isActive
            ? <CardFact icon={Clock} name="Last active" className={online ? 'text-success-strong dark:text-success' : undefined}>{online ? 'Online now' : presenceText || 'Not signed in yet'}</CardFact>
            : <CardFact icon={UserX} name="Status">{deactivatedLabel(user)}</CardFact>}
        </CardFacts>

        <div className="mt-auto flex min-h-11 items-center">
          <ScoreLine kind="person" id={user.id} name={name} row={score} from={scoreWindow.from} to={scoreWindow.to} failed={scoreWindow.failed} />
        </div>
    </CompactCard>
  );
};

export const UserCard = memo(UserCardComponent);

export const UserCardSkeleton = () => <CompactCardSkeleton />;
