import type { ChecklistInstanceItem } from '../../../api/checklistInstances';
import { formatDateTime, formatTimeOnly } from '../checklistDisplay';
import { passingPhotos } from '../photoQuality';

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_MINUTES = 24 * HOUR_MINUTES;

type TimedItem = Pick<ChecklistInstanceItem, 'completedAt' | 'booleanAnswer' | 'images'>;

/** "29 min later", or null when the photo came with the answer or before it. */
const gapText = (from: number, to: number): string | null => {
  const minutes = Math.floor((to - from) / MINUTE_MS);
  if (minutes < 1) return null;
  if (minutes < HOUR_MINUTES) return `${minutes} min later`;
  if (minutes < DAY_MINUTES) {
    const rest = minutes % HOUR_MINUTES;
    return `${Math.floor(minutes / HOUR_MINUTES)} h${rest ? ` ${rest} min` : ''} later`;
  }
  const days = Math.floor(minutes / DAY_MINUTES);
  return `${days} ${days === 1 ? 'day' : 'days'} later`;
};

/** When the photos behind an answer reached the server: "Photo 5:40 PM, 29 min later". Null while there are none. */
export const photoTimeText = ({ completedAt, booleanAnswer, images }: TimedItem): string | null => {
  const kept = passingPhotos(images ?? []).filter(({ purpose = 'GENERAL' }) => purpose === 'GENERAL' || purpose === `CONDITIONAL_${booleanAnswer}`);
  if (!kept.length) return null;
  const first = kept.reduce((earliest, { createdAt }) => (Date.parse(createdAt) < Date.parse(earliest) ? createdAt : earliest), kept[0].createdAt);
  const sameDay = !!completedAt && new Date(completedAt).toDateString() === new Date(first).toDateString();
  const when = sameDay ? formatTimeOnly(first) : formatDateTime(first);
  const gap = completedAt ? gapText(Date.parse(completedAt), Date.parse(first)) : null;
  return `${kept.length === 1 ? 'Photo' : `${kept.length} photos, first`} ${when}${gap ? `, ${gap}` : ''}`;
};
