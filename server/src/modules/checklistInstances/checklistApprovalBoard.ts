import { and, desc, eq, gte, inArray, isNotNull, ne, or, sql, type SQL } from "drizzle-orm"
import { db } from "../../config/db.js"
import { checklistDefinitions, checklistInstanceReviewers, checklistInstances, stores } from "../../db/schema/index.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { isAdminOrPc } from "../../utils/roles.js"
import { approvalCoverService } from "../approvalCover/approvalCover.service.js"
import { headLooksAfterRunSql } from "./checklistHeadDepartments.js"
import { buildMeta, countInstances, dayStartUtc, hydrateInstances, isHod, notAuditExpr, paginate, parentNotDeletedExpr, pendingApprovalScope } from "./checklistInstanceShared.js"
import { missedRunSql } from "./checklistMissedList.js"
import { addDays, orgLocalDate } from "./checklistReportRange.js"

export type ApprovalResponseStatus = "pending" | "approved" | "sent_back" | "missed"

/** `pending` waits for the person asking, `withOthers` for someone else, such as the department head. */
export interface ApprovalCounts {
    total: number
    pending: number
    withOthers: number
    approved: number
    sentBack: number
}

/** `missed` is never part of `total`: nothing came in. */
export type ResponseCounts = ApprovalCounts & { missed: number }

const RESPONDED = ["PENDING_APPROVAL", "APPROVED", "REJECTED"] as const

/** Every run this person may open because they approve it or look after its people: the same rule as assertCanView. */
export const viewScope = async (user: AccessTokenPayload): Promise<SQL | undefined> => {
    const covers = await approvalCoverService.activeCoversFor(user.sub)
    const everyRun = [user, ...covers].some((person) => isAdminOrPc(person.role)) || user.role === "APPROVAL_MANAGER"
    if (everyRun) return undefined
    const reviewerIds = [user.sub, ...covers.map((cover) => cover.id)]
    const headDepartmentIds = [...new Set([user, ...covers].filter(isHod).map((person) => person.departmentId).filter((id): id is string => !!id))]
    return or(
        sql`EXISTS (
            SELECT 1 FROM ${checklistInstanceReviewers} r
            WHERE r.instanceId = ${checklistInstances.id} AND r.userId IN (${sql.join(reviewerIds.map((id) => sql`${id}`), sql`, `)})
        )`,
        ...headDepartmentIds.map((id) => headLooksAfterRunSql(id)),
    )
}

/** The runs sent in over the last `days` days. One still waiting shows however old it is, so it is never lost. */
const scopeOf = async (user: AccessTokenPayload, days: number) => {
    const [mine, visible] = await Promise.all([pendingApprovalScope(user), viewScope(user)])
    const from = dayStartUtc(addDays(orgLocalDate(Date.now()), 1 - days))
    const undecided = eq(checklistInstances.verificationStatus, "PENDING_APPROVAL")
    const waiting = and(undecided, mine)!
    const responded = and(
        // An audit that finished on its marks was never up for approval.
        or(notAuditExpr, ne(checklistInstances.verificationStatus, "APPROVED"), isNotNull(checklistInstances.verifiedAt)),
        inArray(checklistInstances.verificationStatus, [...RESPONDED]),
        parentNotDeletedExpr,
        or(gte(checklistInstances.periodStart, from), gte(checklistInstances.submittedAt, from), undecided),
        visible && or(visible, waiting),
    )
    return { from, undecided, waiting, responded }
}

const countsOf = ({ undecided, waiting }: Pick<Awaited<ReturnType<typeof scopeOf>>, "undecided" | "waiting">) => ({
    total: sql`COUNT(*)`.mapWith(Number),
    pending: sql`COALESCE(SUM(CASE WHEN ${waiting} THEN 1 ELSE 0 END), 0)`.mapWith(Number),
    withOthers: sql`COALESCE(SUM(CASE WHEN ${waiting} THEN 0 WHEN ${undecided} THEN 1 ELSE 0 END), 0)`.mapWith(Number),
    approved: sql`COALESCE(SUM(CASE WHEN ${checklistInstances.verificationStatus} = 'APPROVED' THEN 1 ELSE 0 END), 0)`.mapWith(Number),
    sentBack: sql`COALESCE(SUM(CASE WHEN ${checklistInstances.verificationStatus} = 'REJECTED' THEN 1 ELSE 0 END), 0)`.mapWith(Number),
})

/** One entry per checklist and store, with how many responses came in and how many still wait for this person. */
export const approvalBoard = async (user: AccessTokenPayload, { days }: { days: number }) => {
    const { responded, ...waits } = await scopeOf(user, days)
    return db.select({
        definitionId: checklistInstances.definitionId,
        storeId: checklistInstances.storeId,
        name: checklistDefinitions.name,
        isVeryCritical: checklistDefinitions.isVeryCritical,
        storeName: stores.name,
        latestDay: sql`MAX(${checklistInstances.periodStart})`.mapWith(checklistInstances.periodStart),
        lastSentAt: sql`MAX(${checklistInstances.submittedAt})`.mapWith(checklistInstances.submittedAt),
        ...countsOf(waits),
    })
        .from(checklistInstances)
        .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistInstances.definitionId))
        .innerJoin(stores, eq(stores.id, checklistInstances.storeId))
        .where(responded)
        .groupBy(checklistInstances.definitionId, checklistInstances.storeId, checklistDefinitions.name, checklistDefinitions.isVeryCritical, stores.name)
}

interface ResponsesQuery {
    storeId: string
    days: number
    status?: ApprovalResponseStatus
    page?: number
    limit?: number
}

/** One checklist's responses at one store, latest date first. The counts always cover every status. */
export const approvalResponses = async (user: AccessTokenPayload, definitionId: string, { storeId, days, status, page, limit }: ResponsesQuery) => {
    const paging = paginate(page, limit)
    const { from, responded, ...waits } = await scopeOf(user, days)
    const here = and(eq(checklistInstances.definitionId, definitionId), eq(checklistInstances.storeId, storeId))
    const all = and(responded, here)
    // Only those who look after every store are told what was never sent in.
    const missed = isAdminOrPc(user.role) ? and(missedRunSql, here, gte(checklistInstances.periodStart, from)) : undefined
    const byStatus: Record<Exclude<ApprovalResponseStatus, "missed">, SQL> = {
        pending: waits.undecided,
        approved: eq(checklistInstances.verificationStatus, "APPROVED"),
        sent_back: eq(checklistInstances.verificationStatus, "REJECTED"),
    }
    const where = status === "missed" ? (missed ?? sql`FALSE`) : status ? and(all, byStatus[status]) : all

    const [[counts], missedCount, [checklist], total, rows] = await Promise.all([
        db.select(countsOf(waits)).from(checklistInstances).where(all),
        missed ? countInstances(missed) : 0,
        db.select({ name: checklistDefinitions.name, storeName: stores.name })
            .from(checklistDefinitions)
            .innerJoin(checklistInstances, and(eq(checklistInstances.definitionId, checklistDefinitions.id), or(all, missed)))
            .innerJoin(stores, eq(stores.id, checklistInstances.storeId))
            .limit(1),
        countInstances(where),
        db.select().from(checklistInstances).where(where)
            .orderBy(desc(checklistInstances.periodStart), desc(checklistInstances.submittedAt), desc(checklistInstances.id))
            .limit(paging.limit).offset(paging.offset),
    ])

    const ids = rows.map((row) => row.id)
    const [runs, mine] = await Promise.all([
        hydrateInstances(rows),
        ids.length ? db.select({ id: checklistInstances.id }).from(checklistInstances).where(and(inArray(checklistInstances.id, ids), waits.waiting)) : [],
    ])
    const mineIds = new Set(mine.map((row) => row.id))
    return {
        data: runs.map((run) => ({ ...run, canDecide: mineIds.has(run.id) })),
        meta: { ...buildMeta(paging, total), checklist: checklist ?? null, counts: counts && ({ ...counts, missed: missedCount } satisfies ResponseCounts) },
    }
}
