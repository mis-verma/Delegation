import { and, asc, desc, eq, gt, inArray, isNotNull, lt, or, sql } from "drizzle-orm"
import { z } from "zod"
import { db } from "../../config/db.js"
import { checklistDefinitions, checklistInstanceAssignees, checklistInstances, stores, users } from "../../db/schema/index.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { AUDIT_DAY, auditInDays } from "./auditDay.js"
import { viewScope } from "./checklistApprovalBoard.js"
import { countInstances, dayStartUtc, hydrateInstances, notAuditExpr, parentNotDeletedExpr } from "./checklistInstanceShared.js"
import { addDays } from "./checklistReportRange.js"

/** The most responses one report holds, so a long range never loads thousands of photos at once. */
export const DAY_REPORT_MAX_RUNS = 60
const MAX_DAYS_LISTED = 400

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const dayReportQuerySchema = z
    .object({ storeId: z.string().min(1).max(191), from: day.optional(), to: day.optional() })
    .refine(({ from, to }) => !from === !to && (!from || from <= to!), "Send both days, the first one first.")
export type DayReportQuery = z.infer<typeof dayReportQuerySchema>

/** A run sent back keeps its answers, though it is no longer marked as sent in. */
const SENT_IN = or(
    isNotNull(checklistInstances.submittedAt),
    isNotNull(checklistInstances.sentBackAt),
    inArray(checklistInstances.verificationStatus, ["PENDING_APPROVAL", "APPROVED"]),
)

/** The day a response is filed under: an audit's own day, or the first day the checklist was for. */
const RUN_DAY = sql<string>`DATE_FORMAT(CASE WHEN ${notAuditExpr} THEN ${checklistInstances.periodStart} ELSE ${AUDIT_DAY} END, '%Y-%m-%d')`

const inDays = (from: string, to: string) => or(
    and(notAuditExpr, lt(checklistInstances.periodStart, dayStartUtc(addDays(to, 1))), gt(checklistInstances.periodEnd, dayStartUtc(from))),
    and(sql`NOT ${notAuditExpr}`, auditInDays({ from, to })),
)

const namesOf = async (ids: string[]) => {
    if (!ids.length) return new Map<string, string>()
    const rows = await db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users).where(inArray(users.id, ids))
    return new Map(rows.map((u) => [u.id, [u.firstName, u.lastName].filter(Boolean).join(" ")]))
}

/**
 * Everything people sent in for one checklist or audit at a store on the days asked for, answers and photos included.
 * Without days it is the latest day with a response. It holds only runs the person may open one by one (see assertCanView).
 */
export const dayReport = async (user: AccessTokenPayload, definitionId: string, query: DayReportQuery) => {
    const visible = await viewScope(user)
    const own = sql`EXISTS (SELECT 1 FROM ${checklistInstanceAssignees} a WHERE a.instanceId = ${checklistInstances.id} AND a.userId = ${user.sub})`
    const reach = and(
        eq(checklistInstances.definitionId, definitionId),
        eq(checklistInstances.storeId, query.storeId),
        parentNotDeletedExpr,
        SENT_IN,
        visible && or(visible, own),
    )

    const [days, [checklist]] = await Promise.all([
        db.select({ day: RUN_DAY, responses: sql`COUNT(*)`.mapWith(Number) })
            .from(checklistInstances).where(reach).groupBy(RUN_DAY).orderBy(desc(RUN_DAY)).limit(MAX_DAYS_LISTED),
        db.select({ name: checklistDefinitions.name, storeName: stores.name })
            .from(checklistInstances)
            .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistInstances.definitionId))
            .innerJoin(stores, eq(stores.id, checklistInstances.storeId))
            .where(reach).limit(1),
    ])

    const from = query.from ?? days[0]?.day
    const to = query.to ?? from
    if (!from || !to) return { checklist: checklist ?? null, days, from: null, to: null, total: 0, runs: [] }

    const where = and(reach, inDays(from, to))
    const [total, rows] = await Promise.all([
        countInstances(where),
        db.select({ run: checklistInstances, day: RUN_DAY }).from(checklistInstances).where(where)
            .orderBy(asc(RUN_DAY), asc(checklistInstances.submittedAt), asc(checklistInstances.id)).limit(DAY_REPORT_MAX_RUNS),
    ])
    const runs = await hydrateInstances(rows.map((row) => row.run))
    const dayOf = new Map(rows.map((row) => [row.run.id, row.day]))
    const names = await namesOf([...new Set(runs.flatMap((run) => run.assigneeIds))])
    return {
        checklist: checklist ?? null,
        days,
        from,
        to,
        total,
        runs: runs.map((run) => ({ ...run, day: dayOf.get(run.id)!, assigneeNames: run.assigneeIds.map((id) => names.get(id)).filter((name): name is string => !!name) })),
    }
}
