import { and, gte, inArray, lte, sql, type SQL } from "drizzle-orm"
import { db } from "../../config/db.js"
import { departments, extraWorkingDays, holidays, users } from "../../db/schema/core.js"
import { checklistInstanceAssignees, checklistInstanceItems } from "../../db/schema/checklistInstance.js"
import { isIdleHolidayRunFor, type ExtraDayRule, type WorkingPerson } from "./workingDayRules.js"

type ExtraDay = ExtraDayRule & { date: string }
/** A holiday, and the departments that still work that day. */
export type HolidayRule = { date: string; openDepartmentIds: string[] }
export type OffDayRules = { holidayDates: Set<string>; extras: ExtraDay[] }
export type RunAssignee = WorkingPerson

/** Picking a department picks its sub-departments too, whenever they were added. One query for all the picks. */
const subDepartmentAdder = async (picks: readonly (readonly string[])[]) => {
    const picked = [...new Set(picks.flat())]
    const subs = picked.length
        ? await db.select({ id: departments.id, parentId: departments.parentId }).from(departments).where(inArray(departments.parentId, picked))
        : []
    return (ids: readonly string[]): string[] => [...new Set([...ids, ...subs.filter((s) => s.parentId && ids.includes(s.parentId)).map((s) => s.id)])]
}

export const withSubDepartments = async (rules: readonly HolidayRule[]): Promise<HolidayRule[]> => {
    const add = await subDepartmentAdder(rules.map((r) => r.openDepartmentIds))
    return rules.map((r) => ({ ...r, openDepartmentIds: add(r.openDepartmentIds) }))
}

export const loadHolidays = async (from: string, to: string): Promise<HolidayRule[]> =>
    withSubDepartments(await db.select({ date: holidays.date, openDepartmentIds: holidays.openDepartmentIds })
        .from(holidays).where(and(gte(holidays.date, from), lte(holidays.date, to))))

export const loadExtraDays = async (from: string, to: string): Promise<ExtraDay[]> => {
    const rows = await db.select({ date: extraWorkingDays.date, scope: extraWorkingDays.scope, targetIds: extraWorkingDays.targetIds })
        .from(extraWorkingDays).where(and(gte(extraWorkingDays.date, from), lte(extraWorkingDays.date, to)))
    const add = await subDepartmentAdder(rows.filter((r) => r.scope === "DEPARTMENT").map((r) => r.targetIds))
    return rows.map((r) => (r.scope === "DEPARTMENT" ? { ...r, targetIds: add(r.targetIds) } : r))
}

/** A department that works on a holiday counts in scores the way an extra working day does. */
export const loadOffDayRules = async (from: string, to: string): Promise<OffDayRules> => {
    const [holidayRules, extras] = await Promise.all([loadHolidays(from, to), loadExtraDays(from, to)])
    const open = holidayRules.filter((h) => h.openDepartmentIds.length > 0)
    return {
        holidayDates: new Set(holidayRules.map((h) => h.date)),
        extras: [...extras, ...open.map((h): ExtraDay => ({ date: h.date, scope: "DEPARTMENT", targetIds: h.openDepartmentIds }))],
    }
}

export const hasExtraDay = (rules: OffDayRules, date: string): boolean => rules.extras.some((e) => e.date === date)

/** A daily checklist is never due on a Sunday, holiday or not — it is mentioned as a holiday only when the date is actually one. */
const isSundayDate = (date: string): boolean => new Date(`${date}T00:00:00Z`).getUTCDay() === 0

/** True when the person's department, or the one it sits inside, is in a JSON list of department ids. */
const departmentPickedSql = (ids: SQL, person: SQL): SQL => sql`(
    ${person}.departmentId IS NOT NULL AND (
        JSON_CONTAINS(${ids}, JSON_QUOTE(${person}.departmentId))
        OR EXISTS (SELECT 1 FROM ${departments} pd WHERE pd.id = ${person}.departmentId AND pd.parentId IS NOT NULL AND JSON_CONTAINS(${ids}, JSON_QUOTE(pd.parentId)))
    )
)`

export const notIdleHolidayRunSql = (run: string): SQL => {
    const ci = sql.raw(run)
    const day = sql`DATE_FORMAT(${ci}.periodStart, '%Y-%m-%d')`
    return sql`NOT (
        ${ci}.recurrence <> 'ONE_TIME'
        AND ${ci}.staysOpen = 0
        AND (EXISTS (SELECT 1 FROM ${holidays} h WHERE h.date = ${day}) OR DAYOFWEEK(${ci}.periodStart) = 1)
        AND (NOT EXISTS (SELECT 1 FROM ${checklistInstanceItems} hi WHERE hi.instanceId = ${ci}.id)
             OR EXISTS (SELECT 1 FROM ${checklistInstanceItems} hi WHERE hi.instanceId = ${ci}.id AND hi.isDone = 0))
        AND NOT EXISTS (
            SELECT 1 FROM ${extraWorkingDays} xd WHERE xd.date = ${day} AND (
                xd.scope = 'ALL'
                OR EXISTS (
                    SELECT 1 FROM ${checklistInstanceAssignees} xa JOIN ${users} xu ON xu.id = xa.userId
                    WHERE xa.instanceId = ${ci}.id AND (
                        (xd.scope = 'PEOPLE' AND JSON_CONTAINS(xd.targetIds, JSON_QUOTE(xu.id)))
                        OR (xd.scope = 'DEPARTMENT' AND ${departmentPickedSql(sql`xd.targetIds`, sql`xu`)})
                        OR (xd.scope = 'STORE' AND xu.storeId IS NOT NULL AND JSON_CONTAINS(xd.targetIds, JSON_QUOTE(xu.storeId)))
                    )
                )
                OR (xd.scope = 'STORE'
                    AND NOT EXISTS (SELECT 1 FROM ${checklistInstanceAssignees} xn WHERE xn.instanceId = ${ci}.id)
                    AND JSON_CONTAINS(xd.targetIds, JSON_QUOTE(${ci}.storeId)))
            )
        )
        AND NOT EXISTS (
            SELECT 1 FROM ${holidays} oh
            JOIN ${checklistInstanceAssignees} oa ON oa.instanceId = ${ci}.id
            JOIN ${users} ou ON ou.id = oa.userId
            WHERE oh.date = ${day} AND JSON_LENGTH(oh.openDepartmentIds) > 0 AND ${departmentPickedSql(sql`oh.openDepartmentIds`, sql`ou`)}
        )
    )`
}

export const isIdleHolidayRun = (
    rules: OffDayRules,
    run: { date: string; recurrence: string; complete: boolean; storeId: string; staysOpen?: boolean },
    assignees: readonly RunAssignee[],
): boolean =>
    isIdleHolidayRunFor(
        { recurrence: run.recurrence, complete: run.complete, storeId: run.storeId, staysOpen: run.staysOpen, onHoliday: rules.holidayDates.has(run.date) || isSundayDate(run.date) },
        rules.extras.filter((e) => e.date === run.date),
        assignees,
    )
