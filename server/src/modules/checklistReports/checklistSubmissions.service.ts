import { and, asc, count, desc, eq, gte, inArray, isNull, sql, type AnyColumn, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/mysql-core"
import { db } from "../../config/db.js"
import {
    checklistDefinitionAssignees, checklistDefinitionReviewers, checklistDefinitionStores, checklistDefinitions,
    checklistInstanceAssignees, checklistInstanceItems, checklistInstanceReviewers, checklistInstances, stores, users,
} from "../../db/schema/index.js"
import { instanceConditions } from "../checklistInstances/checklistInstanceShared.js"
import { round1 } from "../scores/scoreFormulas.js"
import { goodExpr, marksEarnedExpr, marksMaxExpr, scoredExpr, weightedGoodExpr, weightedScoredExpr } from "./checklistReport.service.js"
import type { ChecklistSubmissionsQuery, SubmissionPersonRole, SubmissionStatus } from "./checklistReport.validation.js"
import { mergeChecklistPeople, type ChecklistPerson, type ChecklistPersonRow } from "./checklistPeople.js"

export type ChecklistSubmissionRow = {
    id: string
    definitionId: string
    title: string
    recurrence: string
    storeId: string
    storeName: string
    storeCode: string | null
    periodStart: string
    periodEnd: string
    verificationStatus: string
    sentBackAt: string | null
    rejectionCount: number
    submittedAt: string | null
    submittedByName: string | null
    startedAt: string | null
    completedAt: string | null
    verifiedAt: string | null
    verifiedByName: string | null
    totalQuestions: number
    answered: number
    notApplicable: number
    scored: number
    compliant: number
    nonCompliant: number
    compliancePct: number | null
    /** POINTS for an audit, whose score is its marks out of the most on offer. */
    scoringMode: string
    pointsEarned: number
    pointsMax: number
    pointsPct: number | null
}

export type ChecklistSubmissionsPage = { rows: ChecklistSubmissionRow[]; total: number; page: number; limit: number; from: string; to: string }

const ci = checklistInstances
const item = checklistInstanceItems
const submitter = alias(users, "submitter")
const verifier = alias(users, "verifier")

const fullName = (u: { firstName: AnyColumn; lastName: AnyColumn }) =>
    sql<string | null>`NULLIF(TRIM(CONCAT(COALESCE(${u.firstName}, ''), ' ', COALESCE(${u.lastName}, ''))), '')`

const statusCondition = (status: SubmissionStatus): SQL | undefined => {
    switch (status) {
        case "submitted":
            return sql`(${ci.submittedAt} IS NOT NULL OR ${ci.verificationStatus} IN ('PENDING_APPROVAL', 'APPROVED'))`
        case "approved":
            // An audit nobody approved is only "submitted".
            return sql`(${ci.verificationStatus} = 'APPROVED' AND (${ci.scoringMode} = 'RULE' OR ${ci.verifiedAt} IS NOT NULL))`
        case "pending":
            return eq(ci.verificationStatus, "PENDING_APPROVAL")
        case "sent_back":
            return sql`(${ci.verificationStatus} = 'REJECTED' AND ${ci.sentBackAt} IS NOT NULL)`
        case "not_submitted":
            return sql`(${ci.submittedAt} IS NULL AND ${ci.verificationStatus} NOT IN ('PENDING_APPROVAL', 'APPROVED') AND NOT (${ci.verificationStatus} = 'REJECTED' AND ${ci.sentBackAt} IS NOT NULL))`
        default:
            return undefined
    }
}

/** Runs the person filled (assigned or submitted) or reviewed (assigned or approved); both without a role. */
const personCondition = (userId: string | undefined, role: SubmissionPersonRole | undefined): SQL | undefined => {
    if (!userId) return undefined
    const fills = sql`(${ci.submittedBy} = ${userId} OR EXISTS (SELECT 1 FROM ${checklistInstanceAssignees} a WHERE a.instanceId = ${ci.id} AND a.userId = ${userId}))`
    const reviews = sql`(${ci.verifiedBy} = ${userId} OR EXISTS (SELECT 1 FROM ${checklistInstanceReviewers} r WHERE r.instanceId = ${ci.id} AND r.userId = ${userId}))`
    if (role === "fills") return fills
    if (role === "reviews") return reviews
    return sql`(${fills} OR ${reviews})`
}

const iso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : v ? new Date(String(v)).toISOString() : null)
const num = (v: unknown) => Number(v ?? 0)

export type SubmissionChecklistOption = {
    id: string
    title: string
    recurrence: string
    runs: number
    isActive: boolean
    lastRunAt: string | null
    storeCount: number
    /** Everyone who fills or reviews it, so the report can be searched by person. */
    people: ChecklistPerson[]
}

/** Role-based checklists name no one up front; recent runs say who actually got them. */
const RECENT_RUN_DAYS = 120

export const checklistSubmissionsService = {
    /** Every checklist that still exists, with its runs, stores and people, for the report's checklist finder. */
    async checklists(): Promise<SubmissionChecklistOption[]> {
        const since = new Date(Date.now() - RECENT_RUN_DAYS * 86_400_000)
        const name = fullName(users)
        const [rows, storeRows, ...peopleRows] = await Promise.all([
            db
                .select({
                    id: checklistDefinitions.id,
                    title: checklistDefinitions.name,
                    recurrence: checklistDefinitions.recurrence,
                    isActive: checklistDefinitions.isActive,
                    runs: sql<number>`COUNT(${ci.id})`,
                    lastRunAt: sql<Date | null>`MAX(${ci.periodStart})`.mapWith(ci.periodStart),
                })
                .from(checklistDefinitions)
                .leftJoin(ci, and(eq(ci.definitionId, checklistDefinitions.id), isNull(ci.deletedAt)))
                .where(isNull(checklistDefinitions.deletedAt))
                .groupBy(checklistDefinitions.id)
                .orderBy(asc(checklistDefinitions.name)),
            db
                .select({ definitionId: checklistDefinitionStores.definitionId, stores: count() })
                .from(checklistDefinitionStores)
                .groupBy(checklistDefinitionStores.definitionId),
            db
                .select({ definitionId: checklistDefinitionAssignees.definitionId, userId: users.id, name, role: sql<"assignee">`'assignee'` })
                .from(checklistDefinitionAssignees)
                .innerJoin(users, eq(users.id, checklistDefinitionAssignees.userId)),
            db
                .select({ definitionId: checklistDefinitionReviewers.definitionId, userId: users.id, name, role: sql<"reviewer">`'reviewer'` })
                .from(checklistDefinitionReviewers)
                .innerJoin(users, eq(users.id, checklistDefinitionReviewers.userId)),
            db
                .selectDistinct({ definitionId: ci.definitionId, userId: users.id, name, role: sql<"assignee">`'assignee'` })
                .from(checklistInstanceAssignees)
                .innerJoin(ci, eq(ci.id, checklistInstanceAssignees.instanceId))
                .innerJoin(users, eq(users.id, checklistInstanceAssignees.userId))
                .where(and(isNull(ci.deletedAt), gte(ci.periodStart, since))),
            db
                .selectDistinct({ definitionId: ci.definitionId, userId: users.id, name, role: sql<"reviewer">`'reviewer'` })
                .from(checklistInstanceReviewers)
                .innerJoin(ci, eq(ci.id, checklistInstanceReviewers.instanceId))
                .innerJoin(users, eq(users.id, checklistInstanceReviewers.userId))
                .where(and(isNull(ci.deletedAt), gte(ci.periodStart, since))),
        ])
        const storeCount = new Map(storeRows.map((r) => [r.definitionId, num(r.stores)]))
        const people = mergeChecklistPeople(peopleRows.flat() as ChecklistPersonRow[])
        return rows.map((r) => ({
            id: r.id,
            title: r.title,
            recurrence: r.recurrence,
            isActive: !!r.isActive,
            runs: num(r.runs),
            lastRunAt: iso(r.lastRunAt),
            storeCount: storeCount.get(r.id) ?? 0,
            people: people.get(r.id) ?? [],
        }))
    },

    async list(query: ChecklistSubmissionsQuery): Promise<ChecklistSubmissionsPage> {
        const where = and(
            instanceConditions({ definitionId: query.definitionId, recurrence: query.recurrence, from: query.from, to: query.to }),
            query.storeIds?.length ? inArray(ci.storeId, query.storeIds) : undefined,
            personCondition(query.personId, query.personRole),
            statusCondition(query.status),
        )

        const [totalRow] = await db.select({ total: count() }).from(ci).where(where)
        const total = num(totalRow?.total)
        if (!total) return { rows: [], total: 0, page: query.page, limit: query.limit, from: query.from, to: query.to }

        const rows = await db
            .select({
                id: ci.id,
                definitionId: ci.definitionId,
                title: ci.title,
                recurrence: ci.recurrence,
                storeId: ci.storeId,
                storeName: stores.name,
                storeCode: stores.code,
                periodStart: ci.periodStart,
                periodEnd: ci.periodEnd,
                verificationStatus: ci.verificationStatus,
                sentBackAt: ci.sentBackAt,
                rejectionCount: ci.rejectionCount,
                submittedAt: ci.submittedAt,
                submittedByName: fullName(submitter),
                completedFirstAt: ci.completedFirstAt,
                verifiedAt: ci.verifiedAt,
                verifiedByName: fullName(verifier),
                startedAt: sql<Date | null>`MIN(${item.completedAt})`.mapWith(item.completedAt),
                totalQuestions: sql<number>`COUNT(${item.id})`,
                answered: sql<number>`SUM(CASE WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 THEN 1 ELSE 0 END)`,
                notApplicable: sql<number>`SUM(CASE WHEN ${item.isNotApplicable} = 1 THEN 1 ELSE 0 END)`,
                scored: scoredExpr,
                compliant: goodExpr,
                weightedScored: weightedScoredExpr,
                weightedGood: weightedGoodExpr,
                scoringMode: ci.scoringMode,
                pointsEarned: marksEarnedExpr,
                pointsMax: marksMaxExpr,
            })
            .from(ci)
            .innerJoin(stores, eq(stores.id, ci.storeId))
            .leftJoin(submitter, eq(submitter.id, ci.submittedBy))
            .leftJoin(verifier, eq(verifier.id, ci.verifiedBy))
            .leftJoin(item, eq(item.instanceId, ci.id))
            .where(where)
            .groupBy(ci.id, stores.id, submitter.id, verifier.id)
            .orderBy(desc(ci.periodStart), asc(stores.name), asc(ci.id))
            .limit(query.limit)
            .offset((query.page - 1) * query.limit)

        return {
            total,
            page: query.page,
            limit: query.limit,
            from: query.from,
            to: query.to,
            rows: rows.map((r): ChecklistSubmissionRow => {
                const scored = num(r.scored)
                const compliant = num(r.compliant)
                const weightedScored = num(r.weightedScored)
                const pointsMax = num(r.pointsMax)
                const pointsEarned = Math.round(num(r.pointsEarned) * 10) / 10
                return {
                    id: r.id,
                    definitionId: r.definitionId,
                    title: r.title,
                    recurrence: r.recurrence,
                    storeId: r.storeId,
                    storeName: r.storeName,
                    storeCode: r.storeCode,
                    periodStart: iso(r.periodStart)!,
                    periodEnd: iso(r.periodEnd)!,
                    verificationStatus: r.verificationStatus,
                    sentBackAt: iso(r.sentBackAt),
                    rejectionCount: r.rejectionCount,
                    submittedAt: iso(r.submittedAt),
                    submittedByName: r.submittedByName,
                    startedAt: iso(r.startedAt),
                    completedAt: iso(r.submittedAt) ?? iso(r.completedFirstAt),
                    verifiedAt: iso(r.verifiedAt),
                    verifiedByName: r.verifiedByName,
                    totalQuestions: num(r.totalQuestions),
                    answered: num(r.answered),
                    notApplicable: num(r.notApplicable),
                    scored,
                    compliant,
                    nonCompliant: Math.max(0, scored - compliant),
                    compliancePct: weightedScored ? round1((num(r.weightedGood) / weightedScored) * 100) : null,
                    scoringMode: r.scoringMode,
                    pointsEarned,
                    pointsMax,
                    pointsPct: pointsMax ? round1((pointsEarned / pointsMax) * 100) : null,
                }
            }),
        }
    },
}
