import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { IconChip } from '../iconChip';
import { APPROVAL_STATUS_CONFIG, FALLBACK_APPROVAL_CONFIG } from './constants';

export interface ApprovalStatusChipProps {
  /** Verification status string e.g. APPROVED, PENDING_APPROVAL, REJECTED, NOT_SUBMITTED */
  status?: string | null;
  /** Custom label override if needed */
  label?: ReactNode;
  /** Extra class names */
  className?: string;
  /** Phones show the icon only; the label stays for screen readers. */
  compactOnMobile?: boolean;
  /** Accessible title attribute */
  title?: string;
}

/** The approval status of a run or a decision, in the same look as every other status chip. */
export const ApprovalStatusChip = memo(function ApprovalStatusChip({ status = 'PENDING', label, className, title, compactOnMobile = false }: ApprovalStatusChipProps) {
  const config = APPROVAL_STATUS_CONFIG[(status ?? 'PENDING').toUpperCase()] ?? FALLBACK_APPROVAL_CONFIG;
  return (
    <IconChip disc icon={config.icon} tone={config.disc} label={label ?? config.label} title={title} className={cn('shrink-0', className)} iconOnlyOnMobile={compactOnMobile} />
  );
});

ApprovalStatusChip.displayName = 'ApprovalStatusChip';
