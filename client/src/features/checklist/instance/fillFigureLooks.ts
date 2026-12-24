import { ClipboardCheck, ShieldCheck, Timer } from 'lucide-react';
import type { StatLook } from '../../dashboard/StatusFigureStats';

/** Rates are figures, not alarms: each keeps a calm colour of its own, so Missed stays the one red card on the row. */
export const COMPLETION_LOOK: StatLook = { icon: ClipboardCheck, tone: 'primary' };
export const ON_TIME_LOOK: StatLook = { icon: Timer, tone: 'sky' };
export const COMPLIANCE_LOOK: StatLook = { icon: ShieldCheck, tone: 'verify' };
