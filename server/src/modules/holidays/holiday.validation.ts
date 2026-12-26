import { z } from "zod"

const calendarDay = z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-02")
    .refine((value) => {
        const parsed = new Date(`${value}T00:00:00.000Z`)
        return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
    }, "That isn't a real date")

const holidayName = z.string().trim().min(1, "Give the holiday a name").max(100)
const openDepartmentIds = z.array(z.string().min(1).max(191)).max(500).transform((ids) => [...new Set(ids)])

export const createHolidaySchema = z.object({
    date: calendarDay,
    name: holidayName,
    openDepartmentIds: openDepartmentIds.default([]),
})

export const updateHolidaySchema = z.object({ name: holidayName, openDepartmentIds })

export const createHolidaysSchema = z.object({
    holidays: z.array(createHolidaySchema).min(1).max(60),
})

export const previewHolidayQuerySchema = z.object({
    date: calendarDay,
    /** Comma-separated ids of the departments that would still work. */
    open: z.string().max(20_000).default("").transform((v) => v.split(",").filter(Boolean)),
})

export const listHolidaysQuerySchema = z.object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
})

export type CreateHolidayInput = z.infer<typeof createHolidaySchema>
export type UpdateHolidayInput = z.infer<typeof updateHolidaySchema>
