import { getAppLink } from '../../../lib/installPrompt';
import type { AdminUser } from '../../../api/admin';
import { MONTH_LABELS } from '../../dashboard/dashboardDisplay';

/** A person's department as shown beside their store: the store is left out when it is the same one. */
export type DepartmentNameOf = (user: AdminUser) => string | undefined;

export const fullName = (u: Pick<AdminUser, 'firstName' | 'lastName'>) => `${u.firstName} ${u.lastName ?? ''}`.trim();

const formatShortDate = (iso: string) => {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${d.getDate()} ${MONTH_LABELS[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`;
};

export const deactivatedLabel = (u: Pick<AdminUser, 'deactivatedAt'>) =>
  u.deactivatedAt ? `Deactivated ${formatShortDate(u.deactivatedAt)}` : 'Deactivated';

export const peopleCount = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** Opens WhatsApp with the install link already written. */
export const whatsAppAppLink = (phone: string, firstName: string): string => {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  const text = `Hi ${firstName}, install the KaryaOS app here: ${getAppLink()}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
};
