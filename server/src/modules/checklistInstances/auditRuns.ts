import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm"
import { z } from "zod"
import { db } from "../../config/db.js"
import { checklistDefinitions, checklistInstanceItems, checklistInstances, stores } from "../../db/schema/index.js"
import { CHECKLIST_RECURRENCES } from "../../db/schema/checklistDefinition.js"
import { CHECKLIST_VERIFICATION_STATUSES } from "../../db/schema/checklistInstance.js"
import { marksEarnedExpr, marksMaxExpr } from "../checklistReports/checklistReport.service.js"
import { round1 } from "../scores/scoreFormulas.js"
import { AUDIT_DAY, auditInDays } from "./auditDay.js"
import { listChecklistInstancesQuerySchema } from "./checklistInstance.validation.js"
import { instanceSearchCondition } from "./checklistInstanceSearch.js"
import { MISSED_AUDITS_COUNT_FROM } from "./missedAuditsFrom.js"
import { buildMeta, completionCondition, countInstances, hydrateInstances, instanceConditions, paginate } from "./checklistInstanceShared.js"

const AUDIT_SORTS = ["recent", "low", "high", "title"] as const

export const auditRunsQuerySchema = listChecklistInstancesQuerySchema
    .pick({ page: true, limit: true, from: true, to: true, status: true, definitionId: true, storeId: true, assigneeId: true, q: true })
    .extend({
        departmentId: z.string().min(1).max(191).optional(),
        recurrence: z.enum(CHECKLIST_RECURRENCES).optional(),
        approval: z.enum(CHECKLIST_VERIFICATION_STATUSES).optional(),
        marks: z.enum(["full", "cut"]).optional(),
        sort: z.enum(AUDIT_SORTS).default("recent"),
    })
export type AuditRunsQuery = z.infer<typeof auditRunsQuerySchema>

const FINISHED = completionCondition("COMPLETED")
const RUN_MARKS = sql`SELECT ${marksEarnedExpr} / NULLIF(${marksMaxExpr}, 0) FROM ${checklistInstanceItems} WHERE ${checklistInstanceItems.instanceId} = ${checklistInstances.id}`
/** The share of its marks a finished audit scored, 0 to 1. Null while it is open: its marks are not final yet. */
const FINAL_SHARE = sql<number | null>`CASE WHEN ${FINISHED} THEN (${RUN_MARKS}) END`
const SCORES_ZERO = sql`(${completionCondition("MISSED")} AND ${checklistInstances.periodStart} >= ${MISSED_AUDITS_COUNT_FROM})`
/** The same with a missed audit at 0, whatever was answered on it. Null for one without marks to score. */
const COUNTED_SHARE = sql<number | null>`CASE WHEN ${SCORES_ZERO} THEN 0 * (${RUN_MARKS}) ELSE ${FINAL_SHARE} END`

const NEWEST = [desc(AUDIT_DAY), desc(checklistInstances.id)]
const ORDER: Readonly<Record<(typeof AUDIT_SORTS)[number], SQL[]>> = {
    recent: NEWEST,
    low: [sql`${COUNTED_SHARE} IS NULL`, sql`${COUNTED_SHARE} ASC`, ...NEWEST],
    high: [sql`${COUNTED_SHARE} DESC`, ...NEWEST],
    title: [asc(checklistInstances.title), ...NEWEST],
}

const count = (condition: SQL) => sql<number>`COALESCE(SUM(CASE WHEN ${condition} THEN 1 ELSE 0 END), 0)`.mapWith(Number)
const AVERAGE_PCT = sql<number | null>`AVG(${COUNTED_SHARE}) * 100`.mapWith((value: string) => round1(Number(value)))

/** `picked` is what a figure or a chip narrows to. The figures leave it out, so choosing one never changes the others. */
const conditionsOf = (query: AuditRunsQuery) => {
    const { storeId, departmentId, recurrence, definitionId, assigneeId } = query
    const inReach = and(
        instanceConditions({ cadence: "AUDIT", storeId, departmentId, assigneeId, recurrence }),
        auditInDays(query),
        query.q ? instanceSearchCondition(query.q) : undefined,
    )
    const counted = and(inReach, definitionId ? eq(checklistInstances.definitionId, definitionId) : undefined)
    const picked = and(
        query.status ? completionCondition(query.status) : undefined,
        query.approval ? eq(checklistInstances.verificationStatus, query.approval) : undefined,
        query.marks ? sql`${FINAL_SHARE} ${query.marks === "full" ? sql`>= 1` : sql`< 1`}` : undefined,
    )
    return { inReach, counted, picked }
}

/** Every audit, newest first, with the figures of the whole filtered set and the audits it can be narrowed to. */
export const auditRuns = async (query: AuditRunsQuery) => {
    const p = paginate(query.page, query.limit)
    const { inReach, counted, picked } = conditionsOf(query)
    const listed = and(counted, picked)

    const [total, [figures], audits, rows] = await Promise.all([
        countInstances(listed),
        db.select({
            total: sql<number>`COUNT(*)`.mapWith(Number),
            finished: count(FINISHED),
            due: count(completionCondition("DUE")),
            overdue: count(completionCondition("OVERDUE")),
            averagePct: AVERAGE_PCT,
        }).from(checklistInstances).where(counted),
        db.selectDistinct({ id: checklistDefinitions.id, name: checklistDefinitions.name })
            .from(checklistInstances)
            .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistInstances.definitionId))
            .where(inReach)
            .orderBy(asc(checklistDefinitions.name)),
        db.select().from(checklistInstances).where(listed).orderBy(...ORDER[query.sort]).limit(p.limit).offset(p.offset),
    ])

    const data = await hydrateInstances(rows)
    const zeros = rows.length
        ? new Set((await db.select({ id: checklistInstances.id }).from(checklistInstances).where(and(inArray(checklistInstances.id, rows.map((r) => r.id)), SCORES_ZERO))).map((r) => r.id))
        : new Set<string>()

    return { data: data.map((run) => ({ ...run, scoresZero: zeros.has(run.id) })), meta: buildMeta(p, total), figures, audits }
}

/** One entry per audit and store: its latest date, how many were filled or missed, and the marks they averaged, a missed one counting as none. */
export const auditBoard = async (query: AuditRunsQuery) => {
    const { counted, picked } = conditionsOf(query)
    return db.select({
        definitionId: checklistInstances.definitionId,
        storeId: checklistInstances.storeId,
        name: checklistDefinitions.name,
        storeName: stores.name,
        latestDay: sql`MAX(${AUDIT_DAY})`.mapWith(checklistInstances.periodStart),
        total: sql<number>`COUNT(*)`.mapWith(Number),
        filled: count(FINISHED),
        open: count(completionCondition("DUE")),
        missed: count(completionCondition("OVERDUE")),
        scored: sql<number>`COUNT(${COUNTED_SHARE})`.mapWith(Number),
        averagePct: AVERAGE_PCT,
    })
        .from(checklistInstances)
        .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistInstances.definitionId))
        .innerJoin(stores, eq(stores.id, checklistInstances.storeId))
        .where(counted)
        .groupBy(checklistInstances.definitionId, checklistInstances.storeId, checklistDefinitions.name, stores.name)
        .having(picked && sql`${count(picked)} > 0`)
}
