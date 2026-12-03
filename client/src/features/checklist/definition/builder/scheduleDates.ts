const pad2 = (n: number) => String(n).padStart(2, '0');

/** A local calendar day as YYYY-MM-DD. */
export const toDateStr = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** A YYYY-MM-DD key as local midnight, or null for an empty key. */
export const parseDateStr = (v: string): Date | null => (v ? new Date(`${v}T00:00:00`) : null);
