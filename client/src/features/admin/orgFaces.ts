import type { AdminUser } from '../../api/admin';
import { resolveAvatarUrl } from '../../lib/uploadsBase';
import { isDepartmentHead } from './roleBadge';

export interface Face {
  id: string;
  name: string;
  src: string | null;
  isHead: boolean;
}

/** The working people of each store or department, heads first and then A-Z. */
export const facesBy = (users: readonly AdminUser[], key: 'departmentId' | 'storeId'): Map<string, Face[]> => {
  const faces = new Map<string, Face[]>();
  for (const u of users) {
    const id = u[key];
    if (!id || !u.isActive) continue;
    const face = { id: u.id, name: `${u.firstName} ${u.lastName ?? ''}`.trim(), src: resolveAvatarUrl(u.avatarUrl) ?? null, isHead: isDepartmentHead(u.role) };
    const own = faces.get(id);
    if (own) own.push(face);
    else faces.set(id, [face]);
  }
  for (const own of faces.values()) own.sort((a, b) => Number(b.isHead) - Number(a.isHead) || a.name.localeCompare(b.name));
  return faces;
};
