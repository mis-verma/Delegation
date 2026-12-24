import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import { Button, EmptyState, InlineError, PageHeader, PANEL_CLASS, Skeleton, SlidingTabs, ToggleChip } from '../../components';
import { cn } from '@/lib/utils';
import type { Notification } from '../../api/notifications';
import { haptic } from '../../lib/haptics';
import { useMarkAllNotificationsReadMutation, useMarkNotificationReadMutation, useNotificationPages, useUnreadCountQuery } from './hooks';
import { groupNotifications, KIND_FILTERS, matchesKind, notificationPath, type KindFilter } from './notificationDisplay';
import { NotificationItem } from './NotificationItem';
import { EnableAlertsBanner } from './EnableAlertsBanner';

type ReadFilter = 'all' | 'unread';

const EMPTY_COPY: Record<ReadFilter, { icon: typeof Bell; title: string; description: string }> = {
  all: { icon: BellRing, title: 'All caught up', description: 'Updates about your delegations, tickets and checklists will show up here.' },
  unread: { icon: CheckCheck, title: 'Nothing unread', description: 'You have read everything. Switch to All to see earlier updates.' },
};

const ListSkeleton = () => (
  <div className={cn(PANEL_CLASS, 'flex flex-col gap-2 p-3')} role="status" aria-label="Loading notifications">
    {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
  </div>
);

export const NotificationsPage = () => {
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const navigate = useNavigate();
  const pages = useNotificationPages(readFilter === 'unread');
  const { data: unreadCount = 0 } = useUnreadCountQuery();
  const markRead = useMarkNotificationReadMutation();
  const markAllRead = useMarkAllNotificationsReadMutation();

  const shown = useMemo(() => (pages.data?.pages.flat() ?? []).filter((n) => matchesKind(n.type, kind)), [pages.data, kind]);

  const open = (n: Notification) => {
    if (!n.isRead) markRead.mutate(n.id);
    const path = notificationPath(n);
    if (path) navigate(path, { viewTransition: true });
  };

  const swipeRead = (n: Notification) => {
    haptic('tap');
    markRead.mutate(n.id);
  };

  const empty = EMPTY_COPY[readFilter];
  const loading = pages.isPending;
  const failed = pages.isError && !pages.data;

  return (
    <div className="flex w-full flex-col gap-6 pt-2.5">
      <PageHeader
        icon={Bell}
        title="Notifications"
        actions={
          unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={() => markAllRead.mutate()} isLoading={markAllRead.isPending} className="pointer-coarse:h-11">
              <CheckCheck size={14} aria-hidden="true" />
              Mark all read
            </Button>
          )
        }
      />

      <EnableAlertsBanner />

      <div className="flex flex-col gap-3">
        <SlidingTabs
          label="Show notifications"
          value={readFilter}
          onChange={setReadFilter}
          fill="phone"
          options={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread', badge: unreadCount, badgeTone: 'danger' },
          ]}
        />
        <div role="group" aria-label="Filter by kind" className="flex flex-wrap gap-2">
          {KIND_FILTERS.map((f) => (
            <ToggleChip key={f.value} on={kind === f.value} onClick={() => setKind(f.value)} className="pointer-coarse:min-h-11">
              {f.label}
            </ToggleChip>
          ))}
        </div>
      </div>

      {loading && <ListSkeleton />}
      {failed && <InlineError message="Couldn't load notifications." onRetry={() => void pages.refetch()} />}
      {!loading && !failed && shown.length === 0 && !pages.hasNextPage && <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />}

      {shown.length > 0 && (
        <div className="flex flex-col gap-4">
          {groupNotifications(shown).map((group) => (
            <section key={group.label} aria-labelledby={`group-${group.label}`} className={cn(PANEL_CLASS, 'flex flex-col overflow-hidden')}>
              <h2 id={`group-${group.label}`} className="border-b border-border/60 px-4 py-2.5 t-meta font-display font-semibold text-text-secondary">{group.label}</h2>
              <ul className="flex flex-col gap-0.5 p-2">
                {group.items.map((n) => (
                  <NotificationItem key={n.id} notification={n} onOpen={open} onSwipeRead={swipeRead} roomy />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {pages.isError && pages.data && <InlineError message="Couldn't load more." onRetry={() => void pages.fetchNextPage()} />}

      {pages.hasNextPage && (
        <Button variant="outline" onClick={() => void pages.fetchNextPage()} isLoading={pages.isFetchingNextPage} className="self-center pointer-coarse:h-11">
          {shown.length === 0 ? 'Look further back' : 'Load older'}
        </Button>
      )}

      {!pages.hasNextPage && shown.length > 0 && (
        <p className="text-center t-meta text-text-muted">That is everything.</p>
      )}
    </div>
  );
};
