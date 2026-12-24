import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TOOLBAR_ICON_BUTTON } from './controlStyles';

interface RefreshButtonProps {
  updatedAt?: number | null;
  isRefreshing: boolean;
  onRefresh: () => void;
}

/** A small round-trip button. When the figures were last loaded is in its tooltip, not on the page. */
export const RefreshButton = ({ updatedAt, isRefreshing, onRefresh }: RefreshButtonProps) => {
  const label = updatedAt
    ? `Refresh, updated ${new Date(updatedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true })}`
    : 'Refresh the numbers';
  return (
    <button type="button" onClick={onRefresh} disabled={isRefreshing} aria-label={label} title={label} className={TOOLBAR_ICON_BUTTON}>
      <RefreshCw className={cn('size-4', isRefreshing && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
    </button>
  );
};
