import { db } from "../../config/db.js"
import { departments, holidays } from "../../db/schema/core.js"
import { asc, eq, inArray, like } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { AppError } from "../../utils/AppError.js"
import { auditService } from "../audit/audit.service.js"
import { dropRunsNoLongerWorkingOn, generateDueInstances, previewHoliday } from "../../jobs/checklistInstanceGenerator.job.js"
import { orgLocalDate } from "../checklistInstances/checklistReportRange.js"
import type { CreateHolidayInput, UpdateHolidayInput } from "./holiday.validation.js"

const assertDepartmentsExist = async (ids: readonly string[]) => {
    if (!ids.length) return
    const found = await db.select({ id: departments.id }).from(departments).where(inArray(departments.id, [...ids]))
    if (found.length < new Set(ids).size) throw AppError.badRequest("One of the picked departments no longer exists. Pick again.")
}

/** Takes off the runs of people who are now off, and makes today's runs for people who now work. Past days are never filled in again. */
const applyToRuns = async (dates: readonly string[]): Promise<number> => {
    let removedRuns = 0
    for (const date of dates) removedRuns += await dropRunsNoLongerWorkingOn(date)
    const today = orgLocalDate(Date.now())
    if (dates.some((date) => date >= today)) void generateDueInstances().catch((err) => console.error("Creating runs after a holiday change failed:", err))
    return removedRuns
}

const findHoliday = async (id: string) => {
    const [holiday] = await db.select().from(holidays).where(eq(holidays.id, id)).limit(1)
    if (!holiday) throw AppError.notFound("Holiday not found")
    return holiday
}

export const holidayService = {
    async list(year?: number) {
        const where = year ? like(holidays.date, `${year}-%`) : undefined
        return db.select().from(holidays).where(where).orderBy(asc(holidays.date))
    },

    async create(input: CreateHolidayInput, actorId: string) {
        const [existing] = await db.select({ id: holidays.id }).from(holidays).where(eq(holidays.date, input.date)).limit(1)
        if (existing) throw AppError.conflict("That date is already a holiday.")
        await assertDepartmentsExist(input.openDepartmentIds)

        const id = createId()
        await db.insert(holidays).values({ id, ...input, createdBy: actorId })
        const holiday = await findHoliday(id)
        await auditService.record({ entityType: "Holiday", entityId: id, action: "CREATE", actorId, after: holiday })
        return { holiday, removedRuns: await applyToRuns([holiday.date]) }
    },

    async createMany(entries: CreateHolidayInput[], actorId: string) {
        const unique = [...new Map(entries.map((e) => [e.date, e])).values()]
        await assertDepartmentsExist([...new Set(unique.flatMap((e) => e.openDepartmentIds))])
        const taken = new Set(
            (await db.select({ date: holidays.date }).from(holidays).where(inArray(holidays.date, unique.map((e) => e.date)))).map((r) => r.date),
        )
        const fresh = unique.filter((e) => !taken.has(e.date))

        for (const entry of fresh) {
            const id = createId()
            await db.insert(holidays).values({ id, ...entry, createdBy: actorId })
            await auditService.record({ entityType: "Holiday", entityId: id, action: "CREATE", actorId, after: entry })
        }
        return { created: fresh.length, skipped: unique.length - fresh.length, removedRuns: await applyToRuns(fresh.map((e) => e.date)) }
    },

    async update(id: string, input: UpdateHolidayInput, actorId: string) {
        const before = await findHoliday(id)
        const known = new Set(before.openDepartmentIds)
        await assertDepartmentsExist(input.openDepartmentIds.filter((d) => !known.has(d)))

        await db.update(holidays).set({ ...input, updatedAt: new Date() }).where(eq(holidays.id, id))
        const holiday = await findHoliday(id)
        await auditService.record({ entityType: "Holiday", entityId: id, action: "UPDATE", actorId, before, after: holiday })

        const samePeople = known.size === holiday.openDepartmentIds.length && holiday.openDepartmentIds.every((d) => known.has(d))
        return { holiday, removedRuns: samePeople ? 0 : await applyToRuns([holiday.date]) }
    },

    async preview(date: string, openDepartmentIds: string[]) {
        return previewHoliday({ date, openDepartmentIds })
    },

    async remove(id: string, actorId: string) {
        const holiday = await findHoliday(id)
        await db.delete(holidays).where(eq(holidays.id, id))
        await auditService.record({ entityType: "Holiday", entityId: id, action: "DELETE", actorId, before: holiday })
        const backfilled = holiday.date >= orgLocalDate(Date.now())
        if (backfilled) await applyToRuns([holiday.date])
        return { holiday, backfilled }
    },
}
