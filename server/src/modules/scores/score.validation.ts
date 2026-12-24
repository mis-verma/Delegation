import { z } from "zod"

const RECURRENCES = ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "TWICE_WEEKLY", "TWICE_MONTHLY", "ONCE", "all"] as const

export const dayField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-09-01")
export const dayRange = <T extends { from: string; to: string }>(q: T) => q.from <= q.to && Date.parse(q.to) - Date.parse(q.from) <= 366 * 86_400_000

export const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v)
export const optionalId = z.preprocess(blankToUndefined, z.string().min(1).max(191).optional())
export const recurrenceField = z.preprocess(blankToUndefined, z.enum(RECURRENCES).default("all"))

/** The app says "once"; the checklists table says "ONE_TIME". */
export const recurrenceFilter = (value: (typeof RECURRENCES)[number]) => (value === "all" ? undefined : value === "ONCE" ? "ONE_TIME" : value)
