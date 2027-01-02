import { z } from "zod"
import { DAY_PARTS } from "../../db/schema/core.js"

const calendarDay = z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-02")
    .refine((value) => {
        const parsed = new Date(`${value}T00:00:00.000Z`)
        return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    }, "That isn't a real date")

export const createLeaveSchema = z.object({
    userId: z.string().min(1).max(191),
    startDate: calendarDay,
    endDate: calendarDay,
    dayPart: z.enum(DAY_PARTS).default("FULL"),
    reason: z.string().trim().max(191).optional(),
})

export const previewLeaveQuerySchema = z.object({
    userId: z.string().min(1).max(191),
    startDate: calendarDay,
    endDate: calendarDay,
    dayPart: z.enum(DAY_PARTS).default("FULL"),
})

const optionalFilterId = z.preprocess((v) => (v === "" ? undefined : v), z.string().min(1).max(191).optional())

export const leaveStatsQuerySchema = z.object({ from: calendarDay, to: calendarDay, storeId: optionalFilterId, departmentId: optionalFilterId })
    .refine((v) => v.from <= v.to, { message: "The start must be on or before the end", path: ["to"] })
    .refine((v) => (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000 <= 366, { message: "Pick a range of a year or less", path: ["to"] })

export const decideLeaveSchema = z.object({
    note: z.string().trim().max(191).optional(),
})

export const takeBackLeaveSchema = z.object({
    note: z.string("Say why you are rejecting leave that was approved before.").trim().min(1, "Say why you are rejecting leave that was approved before.").max(191),
})

export type CreateLeaveInput = z.infer<typeof createLeaveSchema>
export type PreviewLeaveInput = z.infer<typeof previewLeaveQuerySchema>
