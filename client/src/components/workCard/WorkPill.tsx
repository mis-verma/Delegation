import { cn } from '@/lib/utils';
import { IconChip } from '../iconChip';
import { WORK_PILL_TONE, type WorkPillTone } from './workPillTone';

export const WorkPill = ({ label, tone, className }: { label: string; tone: WorkPillTone; className?: string }) => (
  <IconChip tone={WORK_PILL_TONE[tone]} label={label} className={cn('shrink-0', className)} />
);
