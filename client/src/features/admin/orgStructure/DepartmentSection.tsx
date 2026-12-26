import { memo, useId, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Crown, Layers, TriangleAlert, Users } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { EntityIconTile, AvatarStack, StatePill } from '../../../components';
import { CardChip, ScorePill } from '../directory/orgScores';
import { needsOwnHead } from '../../departments/departmentOptions';
import { ReportsTo } from '../../departments/ReportsTo';
import { resolveAvatarUrl } from '../../../lib/uploadsBase';
import type { DepartmentNode, OrgMovePatch } from './orgStructureDisplay';
import { fullName, isDepartmentHead, isLeavingDropTarget, readDraggedUser, sameDeptsOpen } from './orgStructureDisplay';
import { UserRow } from './UserRow';
import { TreeItem, TreeList } from './TreeBranch';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface DepartmentSectionProps {
  node: DepartmentNode;
  isOpen: boolean;
  forceOpen: boolean;
  /** Whether one of its sub-departments is open. */
  isDeptOpen: (id: string) => boolean;
  onToggle: (id: string) => void;
  onDropUser?: (userId: string, patch: OrgMovePatch) => void;
  onUserDragStart?: (user: DepartmentNode['users'][number]) => void;
  onUserDragEnd?: () => void;
}

const DepartmentSectionComponent = ({ node, isOpen, forceOpen, isDeptOpen, onToggle, onDropUser, onUserDragStart, onUserDragEnd }: DepartmentSectionProps) => {
  const open = isOpen || forceOpen;
  const panelId = useId();
  const [isDropTarget, setIsDropTarget] = useState(false);
  const { department, heads } = node;
  const people = useMemo(
    () => node.users.filter((u) => u.isActive).map((u) => ({ name: fullName(u), src: resolveAvatarUrl(u.avatarUrl) })),
    [node.users]
  );
  const headLabel = heads.length > 0 ? `${fullName(heads[0])}${heads.length > 1 ? ` +${heads.length - 1}` : ''}` : null;

  return (
    <div
      data-org-dept=""
      onDragOver={(e) => {
        if (!onDropUser) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
      }}
      onDragEnter={(e) => {
        if (onDropUser) setIsDropTarget((e.target as Element).closest('[data-org-dept]') === e.currentTarget);
      }}
      onDragLeave={(e) => {
        if (onDropUser && isLeavingDropTarget(e)) setIsDropTarget(false);
      }}
      onDrop={(e) => {
        if (!onDropUser) return;
        e.preventDefault();
        e.stopPropagation();
        setIsDropTarget(false);
        const dragged = readDraggedUser(e);
        if (!dragged || dragged.departmentId === department.id) return;
        onDropUser(dragged.id, { departmentId: department.id, ...(department.storeId ? { storeId: department.storeId } : {}) });
      }}
      className={cn(
        '@container flex flex-col rounded-2xl border overflow-hidden bg-surface transition-colors duration-200',
        isDropTarget
          ? 'border-primary-400 bg-primary-500/10 dark:bg-primary-500/15 outline outline-2 -outline-offset-2 outline-primary-500/40'
          : 'border-border hover:border-primary-300'
      )}
    >
      <div className="relative">
        <button
          type="button"
          onClick={forceOpen ? undefined : () => onToggle(department.id)}
          aria-expanded={open}
          aria-controls={panelId}
          aria-disabled={forceOpen || undefined}
          className={cn(
            'flex w-full min-h-11 items-start gap-3 p-4 pr-28 text-left transition-colors duration-200 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500/40',
            open && 'bg-linear-to-r from-primary-500/8 to-transparent',
            forceOpen ? 'cursor-default' : 'cursor-pointer'
          )}
        >
          <EntityIconTile icon={Layers} tone="primary" className="size-9" iconClassName="size-4" />
          <div className="min-w-0 flex-1 flex flex-col gap-1.5">
            <span className="t-card font-display font-bold leading-snug text-text line-clamp-2 break-words">{department.shortName}</span>
            {isDropTarget ? (
              <span className="t-meta font-display font-semibold text-primary-600 dark:text-primary-400">Drop to move here</span>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <CardChip icon={Users} tone="primary" label={`${node.activeCount} ${node.activeCount === 1 ? 'member' : 'members'}`} />
                {headLabel ? (
                  <CardChip icon={Crown} label={headLabel} title={`Head: ${headLabel}`} />
                ) : !needsOwnHead(department) ? null : (
                  <CardChip icon={TriangleAlert} tone="warning" label="No head" />
                )}
                {node.subs.length > 0 && <CardChip icon={Layers} label={`${node.subs.length} ${node.subs.length === 1 ? 'sub-department' : 'sub-departments'}`} />}
                {!department.isActive && <StatePill tone="off" label="Inactive" />}
                <ReportsTo id={department.reportsToId} className="t-meta font-display text-text-muted" />
              </div>
            )}
          </div>
          <AvatarStack people={people} max={3} size="sm" className="hidden @md:flex shrink-0 self-center" />
        </button>
        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
          {!department.reportsToId && <ScorePill kind="department" id={department.id} name={department.name} />}
          <ChevronDown className={cn('pointer-events-none size-4 text-text-light shrink-0 transition-transform duration-300', open && 'rotate-180')} aria-hidden />
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="overflow-hidden"
          >
            <div className="p-3 border-t border-border/70 bg-surface-hover/40">
              {node.users.length === 0 && node.subs.length === 0 ? (
                <p className="px-2.5 py-3 t-meta font-display text-text-muted">Nobody is in this department yet. Drag someone here, or use Move to on their row.</p>
              ) : (
                <TreeList label={`People in ${department.name}`}>
                  {node.users.map((u) => (
                    <TreeItem key={u.id} tone="leaf" className="pb-1.5 last:pb-0">
                      <UserRow
                        user={u}
                        isHead={isDepartmentHead(u)}
                        storeMismatch={node.storeMismatch.get(u.id)}
                        onDragStart={onUserDragStart}
                        onDragEnd={onUserDragEnd}
                      />
                    </TreeItem>
                  ))}
                  {node.subs.map((sub) => (
                    <TreeItem key={sub.department.id} tone="primary" className="pb-1.5 last:pb-0">
                      <DepartmentSection
                        node={sub}
                        isOpen={isDeptOpen(sub.department.id)}
                        forceOpen={forceOpen}
                        isDeptOpen={isDeptOpen}
                        onToggle={onToggle}
                        onDropUser={onDropUser}
                        onUserDragStart={onUserDragStart}
                        onUserDragEnd={onUserDragEnd}
                      />
                    </TreeItem>
                  ))}
                </TreeList>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const DepartmentSection = memo(DepartmentSectionComponent, ({ isDeptOpen: before, ...prev }, { isDeptOpen: after, ...next }) =>
  (Object.keys(next) as (keyof typeof next)[]).every((key) => prev[key] === next[key]) && sameDeptsOpen(next.node.subs, before, after));
DepartmentSection.displayName = 'DepartmentSection';
