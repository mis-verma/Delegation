import { memo } from 'react';
import { InlineError } from '../../../components';
import { FigureStrip, type StripFigure } from '../../dashboard/FigureStrip';
import { useOrgCounts } from '../../dashboard/scoreQueries';
import { useCanOpen } from '../../owner/useReadOnlyViewer';

const inactive = (n: number) => (n > 0 ? `${n} inactive` : 'All active');

/** How big the organisation is. Each figure opens its list for whoever may see it. */
export const OrgCountsStrip = memo(() => {
  const canOpen = useCanOpen();
  const { data, isError, refetch } = useOrgCounts(true);
  if (isError && !data) return <InlineError message="Couldn't load the organisation counts." onRetry={() => void refetch()} />;

  const listOf = (tab: string) => {
    const href = `/admin/directory?tab=${tab}`;
    return canOpen(href) ? href : undefined;
  };
  const withoutLead = data ? Math.max(0, data.departments.active - data.departmentsWithLead) : 0;
  const loading = !data;
  const figures: StripFigure[] = [
    { key: 'stores', label: 'Stores', value: data?.stores.active ?? null, caption: data && inactive(data.stores.inactive), to: listOf('stores'), loading },
    { key: 'departments', label: 'Departments', short: 'Depts', value: data?.departments.active ?? null, caption: data && inactive(data.departments.inactive), to: listOf('departments'), loading },
    {
      key: 'people',
      label: 'Employees',
      short: 'People',
      value: data?.employees.active ?? null,
      caption: data && (data.employees.joinedLast30Days > 0 ? `${data.employees.joinedLast30Days} joined in 30 days` : 'No one new in 30 days'),
      to: listOf('users'),
      loading,
    },
    {
      key: 'lead',
      label: 'Without a manager',
      short: 'No manager',
      value: data ? withoutLead : null,
      tone: withoutLead > 0 ? 'bad' : 'plain',
      caption: data && (withoutLead > 0 ? 'Departments that need one' : 'Every department has one'),
      to: listOf('departments'),
      loading,
    },
  ];
  return <FigureStrip label="Your organisation" figures={figures} />;
});
OrgCountsStrip.displayName = 'OrgCountsStrip';
