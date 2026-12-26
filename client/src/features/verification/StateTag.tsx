import { cn } from '@/lib/utils';
import { STATE_LOOK, type ResponseState } from './responseState';

const TAG = 'inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 t-meta font-display font-semibold';

export const StateTag = ({ state }: { state: ResponseState | 'pending' }) =>
  state === 'pending'
    ? <span className={cn(TAG, 'bg-gold/20 text-gold-deep dark:text-gold')}>Pending</span>
    : <span className={cn(TAG, STATE_LOOK[state].tag)}>{STATE_LOOK[state].label}</span>;
