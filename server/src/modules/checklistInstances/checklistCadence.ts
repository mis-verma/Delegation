import type { ChecklistRecurrence } from "../../db/schema/checklistDefinition.js"

/** The cadence tabs on the checklist lists. Twice-weekly runs sit under Weekly and twice-monthly under Monthly. */
export const CHECKLIST_CADENCES = ["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"] as const
export type ChecklistCadence = (typeof CHECKLIST_CADENCES)[number]

export const CADENCE_RECURRENCES: Readonly<Record<ChecklistCadence, readonly ChecklistRecurrence[]>> = {
    DAILY: ["DAILY"],
    WEEKLY: ["WEEKLY", "TWICE_WEEKLY"],
    MONTHLY: ["MONTHLY", "TWICE_MONTHLY"],
    QUARTERLY: ["QUARTERLY"],
    YEARLY: ["YEARLY"],
}

export const parseCadence = (value: unknown): ChecklistCadence | undefined =>
    typeof value === "string" && (CHECKLIST_CADENCES as readonly string[]).includes(value) ? (value as ChecklistCadence) : undefined
