import { ClipboardCheck, ShieldCheck, Timer } from 'lucide-react';
import type { StatTone } from '../../dashboard/StatusFigureStats';

/** Rates are figures, not alarms: each keeps a calm colour of its own, so Missed stays the one red card on the row. */
export const COMPLETION_TONE: StatTone = { icon: ClipboardCheck, tile: 'bg-primary-600', selected: 'border-primary-500/45 bg-primary-500/[0.06]' };
export const ON_TIME_TONE: StatTone = { icon: Timer, tile: 'bg-vivid-sky', selected: 'border-vivid-sky/50 bg-vivid-sky/[0.07]' };
export const COMPLIANCE_TONE: StatTone = { icon: ShieldCheck, tile: 'bg-status-verify', selected: 'border-status-verify/50 bg-status-verify/[0.07]' };
