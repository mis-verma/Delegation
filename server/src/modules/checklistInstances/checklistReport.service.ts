import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { sql, type SQL } from "drizzle-orm"
import { ANSWER_PHOTO_ASKED_SQL, ANSWER_PHOTO_COUNT_SQL } from "./answerPhotoSql.js"
import {
    checklistInstances,
    checklistInstanceAssignees,
    checklistInstanceItems,
    checklistInstanceImages,
    checklistInstanceItemSubmissions,
    checklistInstanceItemSubmissionImages,
    checklistInstanceItemSubmissionAccessories,
    checklistDefinitions,
    users,
    stores,
    departments,
} from "../../db/schema/index.js"
import { GATED_BOOLEAN_ITEM_EXPR, FLAGGED_BOOLEAN_ANSWER_EXPR } from "../../utils/checklistBooleanFlags.js"
import { REPORT_DATE_FORMATS, RANGE_BUCKET, resolveReportWindow, zeroFill, type ReportGroupBy } from "./checklistReportRange.js"
import type { ChecklistReportScope } from "./checklistReportScope.js"
import { countsInSql, inTeamOf } from "../departments/departmentTeams.js"
import { AppError } from "../../utils/AppError.js"
import { MAX_RANGE_DAYS } from "../checklistReports/checklistReport.validation.js"
import { isRankable, pooledCompliancePct, round1 } from "../scores/scoreFormulas.js"
import { FAILED_PHOTO_SQL } from "../checklistInstanceImages/photoFailure.js"
import { auditFractionSql, auditPassSql } from "./auditScore.js"
import { notIdleHolidayRunSql } from "../scores/offDayRules.js"
import { criticalWeightOn, unansweredCheckableOn } from "../checklistReports/checklistReport.service.js"

const ROUND = (n: number, d: number) => (d ? round1((n / d) * 100) : null)

const LOCAL_NOW = sql`DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${env.CHECKLIST_TIMEZONE_OFFSET_MINUTES} MINUTE)`
const RUN_DEADLINE = sql`(CASE
    WHEN ci.cutoffTime IS NULL THEN TIMESTAMP(DATE(ci.periodEnd))
    WHEN ci.opensTime IS NOT NULL AND ci.cutoffTime < ci.opensTime
        THEN TIMESTAMP(DATE_ADD(DATE(ci.periodStart), INTERVAL 1 DAY), CONCAT(ci.cutoffTime, ':00'))
    ELSE TIMESTAMP(DATE(ci.periodStart), CONCAT(ci.cutoffTime, ':00'))
END)`

const ANSWERED = sql`(cii.isDone = 1 AND cii.isNotApplicable = 0)`

const RULE_SCORED = sql`(${ANSWERED} AND cii.waivedAt IS NULL AND (
    (cii.itemType IN ('YES_NO', 'PASS_FAIL') AND COALESCE(JSON_LENGTH(cii.acceptableAnswers), 0) > 0 AND cii.booleanAnswer IS NOT NULL)
    OR (cii.itemType IN ('MULTIPLE_CHOICE', 'DROPDOWN') AND COALESCE(JSON_LENGTH(cii.acceptableAnswers), 0) > 0 AND cii.textValue IS NOT NULL AND cii.textValue <> '')
    OR (cii.itemType IN ('NUMBER_ENTRY', 'RATING') AND (cii.acceptableMin IS NOT NULL OR cii.acceptableMax IS NOT NULL) AND cii.numericValue IS NOT NULL)
))`

const RULE_OK = sql`(CASE
    WHEN cii.itemType IN ('YES_NO', 'PASS_FAIL') THEN JSON_CONTAINS(cii.acceptableAnswers, JSON_QUOTE(cii.booleanAnswer))
    WHEN cii.itemType IN ('MULTIPLE_CHOICE', 'DROPDOWN') THEN JSON_CONTAINS(cii.acceptableAnswers, JSON_QUOTE(cii.textValue))
    ELSE (cii.acceptableMin IS NULL OR cii.numericValue >= cii.acceptableMin) AND (cii.acceptableMax IS NULL OR cii.numericValue <= cii.acceptableMax)
END)`

const AUDIT_FRACTION = auditFractionSql(sql`cii.id`)
const AUDIT_SCORED = sql`(CASE WHEN cii.itemType = 'AUDIT' AND ${ANSWERED} AND cii.waivedAt IS NULL THEN ${AUDIT_FRACTION} IS NOT NULL ELSE 0 END)`
const AUDIT_UNSENT = sql`(${AUDIT_SCORED} AND cii.sendBackCount = 0)`

const SENT_BACK = sql`(cii.isNotApplicable = 0 AND cii.sendBackCount > 0 AND cii.waivedAt IS NULL)`
const SCORED = sql`(${RULE_SCORED} OR ${AUDIT_SCORED} OR ${SENT_BACK})`
const RULE_GOOD = sql`(${RULE_SCORED} AND cii.sendBackCount = 0 AND ${RULE_OK})`
const GOOD = sql`(${RULE_GOOD} OR (${AUDIT_UNSENT} AND ${auditPassSql(sql`cii.id`, AUDIT_FRACTION)}))`
const GOOD_VALUE = sql`(CASE WHEN ${RULE_GOOD} THEN 1 WHEN ${AUDIT_UNSENT} THEN ${AUDIT_FRACTION} ELSE 0 END)`
const WEIGHT = sql`(CASE WHEN cii.isCritical = 1 THEN 2 ELSE 1 END)`

const ITEM_PHOTO_COUNT = sql`(
    (SELECT COUNT(*) FROM ${checklistInstanceImages} im
        WHERE im.checklistInstanceItemId = cii.id AND im.purpose = 'GENERAL' AND (cii.requiresLivePhoto = 0 OR im.captureMethod = 'LIVE') AND NOT ${FAILED_PHOTO_SQL("im")})
    + (CASE WHEN cii.itemType = 'AUDIT' THEN
        (SELECT COUNT(*) FROM ${checklistInstanceItemSubmissionImages} si
            JOIN ${checklistInstanceItemSubmissions} su ON su.id = si.submissionId
            WHERE su.itemId = cii.id AND (cii.requiresLivePhoto = 0 OR si.captureMethod = 'LIVE'))
       ELSE 0 END)
)`
const AUDIT_PHOTO_WAIVED = sql`(cii.itemType = 'AUDIT' AND cii.auditPhotoOnlyOnMiss = 1 AND NOT EXISTS (
    SELECT 1 FROM ${checklistInstanceItemSubmissions} msu
    JOIN ${checklistInstanceItemSubmissionAccessories} mac ON mac.submissionId = msu.id
    WHERE msu.itemId = cii.id AND msu.isDone = 1 AND msu.isNotApplicable = 0 AND mac.checked = 0
))`
const FIXED_PHOTO_ITEM = sql`(cii.requiredImageCount > 0 AND NOT ${AUDIT_PHOTO_WAIVED})`
const PHOTO_ITEM = sql`(${ANSWERED} AND (${FIXED_PHOTO_ITEM} OR ${ANSWER_PHOTO_ASKED_SQL}))`
const PHOTO_OK = sql`(CASE
    WHEN NOT ${PHOTO_ITEM} THEN 0
    WHEN ${FIXED_PHOTO_ITEM} THEN ${ITEM_PHOTO_COUNT} >= cii.requiredImageCount
    ELSE ${ANSWER_PHOTO_COUNT_SQL} >= 1
END)`

export type ChecklistReportQuery = {
    groupBy: ReportGroupBy
    from?: string
    to?: string
    includeDeleted?: boolean
    assigneeId?: string
}

const filterConditions = (
    scope: ChecklistReportScope,
    window: { fromDate: string; toExclusive: string },
    includeDeleted: boolean,
    activeStoresOnly: boolean,
    assigneeId?: string,
): SQL[] => {
    const conditions: SQL[] = [sql`ci.periodStart >= ${window.fromDate}`, sql`ci.periodStart < ${window.toExclusive}`, sql`ci.scoringMode = 'RULE'`, notIdleHolidayRunSql("ci")]
    if (!includeDeleted) conditions.push(sql`d.deletedAt IS NULL`)
    if (activeStoresOnly) conditions.push(sql`st.isActive = 1`)
    if (scope.storeId) conditions.push(sql`ci.storeId = ${scope.storeId}`)
    if (assigneeId) {
        conditions.push(sql`EXISTS (
            SELECT 1 FROM ${checklistInstanceAssignees} pa
            WHERE pa.instanceId = ci.id AND pa.userId = ${assigneeId}
        )`)
    }
    if (scope.departmentId) {
        conditions.push(sql`EXISTS (
            SELECT 1 FROM ${checklistInstanceAssignees} a
            JOIN ${users} u ON u.id = a.userId
            WHERE a.instanceId = ci.id AND ${inTeamOf(sql`u.departmentId`, scope.departmentId)}
        )`)
    }
    return conditions
}

/** Answers count for the department of whoever gave them: one department and its team, or each row's own when split by department. */
const creditFilter = (scope: ChecklistReportScope, perDepartment: boolean) => scope.departmentId || perDepartment
    ? sql` AND EXISTS (
        SELECT 1 FROM ${users} cu
        JOIN ${departments} cd ON cd.id = cu.departmentId
        WHERE cu.id = (CASE WHEN cii.sendBackCount > 0 AND cii.sentBackFrom IS NOT NULL THEN cii.sentBackFrom ELSE cii.completedBy END)
          AND ${scope.departmentId ? inTeamOf(sql`cd.id`, scope.departmentId) : sql`${countsInSql(sql`cd`, scope)} = ra.departmentId`}
    )`
    : sql``

/** 1 for a run whose deadline passed with questions still unanswered: its unanswered checkable questions then count as checked and not OK. */
const MISSED_RUN = sql`(CASE WHEN ${RUN_DEADLINE} <= ${LOCAL_NOW} AND MIN(cii.isDone) = 0 THEN 1 ELSE 0 END)`

const runAggregateSql = (conditions: SQL[], scope: ChecklistReportScope = {}, perDepartment = false) => sql`
    SELECT
        ${perDepartment ? sql`ra.departmentId AS departmentId,` : sql``}
        ci.id AS id,
        ci.storeId AS storeId,
        ci.periodStart AS periodStart,
        ci.verificationStatus AS verificationStatus,
        ci.rejectionCount AS rejectionCount,
        CASE WHEN ${RUN_DEADLINE} <= ${LOCAL_NOW} OR MIN(cii.isDone) = 1 THEN 1 ELSE 0 END AS isDue,
        SUM(cii.isNotApplicable = 0) AS applicableItems,
        SUM(${ANSWERED}) AS doneItems,
        SUM(CASE WHEN ${PHOTO_ITEM} THEN 1 ELSE 0 END) AS photoItems,
        SUM(${PHOTO_OK}) AS photoOkItems,
        SUM(CASE WHEN ${ANSWERED} AND ${GATED_BOOLEAN_ITEM_EXPR} THEN 1 ELSE 0 END) AS gatedItems,
        SUM(CASE WHEN ${ANSWERED} AND ${FLAGGED_BOOLEAN_ANSWER_EXPR} THEN 1 ELSE 0 END) AS flaggedItems,
        SUM(CASE WHEN ${SCORED} THEN 1 ELSE 0 END) + ${MISSED_RUN} * SUM(CASE WHEN ${unansweredCheckableOn("cii")} THEN 1 ELSE 0 END) AS scoredItems,
        SUM(CASE WHEN ${GOOD} THEN 1 ELSE 0 END) AS goodItems,
        SUM(CASE WHEN ${SCORED}${creditFilter(scope, perDepartment)} THEN ${WEIGHT} ELSE 0 END)
            + ${MISSED_RUN} * SUM(CASE WHEN ${unansweredCheckableOn("cii")} THEN ${criticalWeightOn("cii")} ELSE 0 END) AS weightedScoredItems,
        SUM(CASE WHEN ${SCORED}${creditFilter(scope, perDepartment)} THEN ${WEIGHT} * ${GOOD_VALUE} ELSE 0 END) AS weightedGoodItems
    FROM ${checklistInstances} ci
    JOIN ${checklistInstanceItems} cii ON cii.instanceId = ci.id
    ${perDepartment ? sql`JOIN (
        SELECT DISTINCT a.instanceId AS instanceId, ${countsInSql(sql`ud`, scope)} AS departmentId
        FROM ${checklistInstanceAssignees} a
        JOIN ${users} u ON u.id = a.userId
        JOIN ${departments} ud ON ud.id = u.departmentId
        ${scope.departmentId ? sql`WHERE ${inTeamOf(sql`ud.id`, scope.departmentId)}` : sql``}
    ) ra ON ra.instanceId = ci.id` : sql``}
    JOIN ${checklistDefinitions} d ON d.id = ci.definitionId
    JOIN ${stores} st ON st.id = ci.storeId
    WHERE ${sql.join(conditions, sql` AND `)}
    GROUP BY ${perDepartment ? sql`ra.departmentId, ` : sql``}ci.id, ci.storeId, ci.periodStart, ci.verificationStatus, ci.rejectionCount, ci.periodEnd, ci.cutoffTime, ci.opensTime
`

const GROUP_METRICS = sql`
    COALESCE(SUM(CASE WHEN r.isDue = 1 THEN r.applicableItems END), 0) AS totalItems,
    COALESCE(SUM(CASE WHEN r.isDue = 1 THEN r.doneItems END), 0) AS doneItems,
    COALESCE(SUM(r.isDue), 0) AS dueRuns,
    COALESCE(SUM(r.photoItems), 0) AS photoItems,
    COALESCE(SUM(r.photoOkItems), 0) AS photoOkItems,
    COALESCE(SUM(r.gatedItems), 0) AS gatedItems,
    COALESCE(SUM(r.flaggedItems), 0) AS flaggedItems,
    COALESCE(SUM(r.scoredItems), 0) AS scoredItems,
    COALESCE(SUM(r.goodItems), 0) AS goodItems,
    COALESCE(SUM(r.weightedScoredItems), 0) AS weightedScoredItems,
    COALESCE(SUM(r.weightedGoodItems), 0) AS weightedGoodItems,
    COUNT(CASE WHEN r.verificationStatus IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED') OR r.rejectionCount > 0 THEN 1 END) AS submittedRuns,
    COUNT(CASE WHEN r.verificationStatus = 'APPROVED' OR r.rejectionCount > 0 THEN 1 END) AS decidedRuns,
    COUNT(CASE WHEN r.verificationStatus = 'APPROVED' AND r.rejectionCount = 0 THEN 1 END) AS firstAttemptApproved,
    COUNT(CASE WHEN r.verificationStatus = 'PENDING_APPROVAL' AND r.rejectionCount = 0 THEN 1 END) AS pendingRuns
`

type MetricRow = Record<string, unknown>

export type ScoreRun = {
    id: string
    title: string
    storeName: string
    day: string
    doneItems: number
    totalItems: number
    completionRate: number | null
    complianceRate: number | null
    verificationStatus: string
}
const n = (v: unknown) => Number(v ?? 0)

const metricsOf = (r: MetricRow) => ({
    totalItems: n(r.totalItems),
    doneItems: n(r.doneItems),
    completionRate: ROUND(n(r.doneItems), n(r.totalItems)),
    itemsDone: n(r.doneItems),
    itemsApplicable: n(r.totalItems),
    itemsDonePct: ROUND(n(r.doneItems), n(r.totalItems)),
    dueRuns: n(r.dueRuns),
    rankable: isRankable(n(r.dueRuns)),
    itemsRequiringPhotos: n(r.photoItems),
    qualityRate: ROUND(n(r.photoOkItems), n(r.photoItems)),
    gatedBooleanItems: n(r.gatedItems),
    issueRate: ROUND(n(r.flaggedItems), n(r.gatedItems)),
    scoredAnswers: n(r.scoredItems),
    complianceRate: pooledCompliancePct([{ weightedGood: n(r.weightedGoodItems), weightedScored: n(r.weightedScoredItems) }]),
    weightedGood: n(r.weightedGoodItems),
    weightedScored: n(r.weightedScoredItems),
    submittedInstances: n(r.submittedRuns),
    decidedRuns: n(r.decidedRuns),
    firstAttemptApproved: n(r.firstAttemptApproved),
    pendingRuns: n(r.pendingRuns),
    approvalRate: ROUND(n(r.firstAttemptApproved), n(r.decidedRuns)),
})

const emptyBucket = (bucket: string) => ({ bucket, ...metricsOf({}) })

const assertRangeAllowed = (window: { fromDate: string; toDate: string }, explicit: boolean) => {
    if (!explicit) return
    const days = Math.round((Date.parse(`${window.toDate}T00:00:00.000Z`) - Date.parse(`${window.fromDate}T00:00:00.000Z`)) / 86_400_000) + 1
    if (days < 1) throw AppError.badRequest("The start date must be on or before the end date.")
    if (days > MAX_RANGE_DAYS) throw AppError.badRequest(`Pick a period of ${MAX_RANGE_DAYS} days or less.`)
}

export const checklistReportService = {
    async complianceReport(scope: ChecklistReportScope | null, query: ChecklistReportQuery) {
        const window = resolveReportWindow(query.groupBy, query.from, query.to)
        assertRangeAllowed(window, !!query.from)
        if (!scope) return zeroFill([], query.groupBy, window, emptyBucket)

        const conditions = filterConditions(scope, window, query.includeDeleted === true, false, query.assigneeId)
        const bucketExpr = query.groupBy === "none"
            ? sql.raw(`'${RANGE_BUCKET}'`)
            : sql`DATE_FORMAT(r.periodStart, ${REPORT_DATE_FORMATS[query.groupBy]})`

        const [rows] = await db.execute(sql`
            SELECT ${bucketExpr} AS bucket, ${GROUP_METRICS}
            FROM (${runAggregateSql(conditions, scope)}) r
            GROUP BY bucket
            ORDER BY bucket ASC
        `)

        const buckets = (rows as unknown as MetricRow[]).map((r) => ({ bucket: String(r.bucket), ...metricsOf(r) }))
        return zeroFill(buckets, query.groupBy, window, emptyBucket)
    },

    async byStoreReport(scope: ChecklistReportScope | null, query: { from?: string; to?: string }) {
        if (!scope) return []
        const window = resolveReportWindow("none", query.from, query.to)
        assertRangeAllowed(window, !!query.from)
        const conditions = filterConditions(scope, window, false, true)

        const [rows] = await db.execute(sql`
            SELECT r.storeId AS storeId, st.name AS storeName, ${GROUP_METRICS}
            FROM (${runAggregateSql(conditions, scope)}) r
            JOIN ${stores} st ON st.id = r.storeId
            GROUP BY r.storeId, st.name
            ORDER BY st.name ASC
        `)

        return (rows as unknown as MetricRow[]).map((r) => {
            const m = metricsOf(r)
            return {
                storeId: String(r.storeId),
                storeName: String(r.storeName),
                completionRate: m.completionRate,
                qualityRate: m.qualityRate,
                approvalRate: m.approvalRate,
                complianceRate: m.complianceRate,
                weightedGood: m.weightedGood,
                weightedScored: m.weightedScored,
                itemsDonePct: m.itemsDonePct,
                itemsDone: m.itemsDone,
                itemsApplicable: m.itemsApplicable,
                dueRuns: m.dueRuns,
                rankable: m.rankable,
                items: m.totalItems,
            }
        })
    },

    async storeDailyReport(scope: ChecklistReportScope | null, query: { from?: string; to?: string }) {
        if (!scope) return []
        const window = resolveReportWindow("day", query.from, query.to)
        assertRangeAllowed(window, !!query.from)
        const conditions = filterConditions(scope, window, false, true)

        const [rows] = await db.execute(sql`
            SELECT r.storeId AS storeId, st.name AS storeName, DATE_FORMAT(r.periodStart, '%Y-%m-%d') AS day, ${GROUP_METRICS}
            FROM (${runAggregateSql(conditions, scope)}) r
            JOIN ${stores} st ON st.id = r.storeId
            GROUP BY r.storeId, st.name, day
            ORDER BY st.name ASC, day ASC
        `)

        return (rows as unknown as MetricRow[]).map((r) => {
            const m = metricsOf(r)
            return {
                storeId: String(r.storeId),
                storeName: String(r.storeName),
                day: String(r.day),
                completionRate: m.completionRate,
                complianceRate: m.complianceRate,
                doneItems: m.doneItems,
                totalItems: m.totalItems,
                itemsDonePct: m.itemsDonePct,
                itemsDone: m.itemsDone,
                itemsApplicable: m.itemsApplicable,
                weightedGood: m.weightedGood,
                weightedScored: m.weightedScored,
                dueRuns: m.dueRuns,
                rankable: m.rankable,
            }
        })
    },

    async departmentMonthlyReport(scope: ChecklistReportScope | null, query: { from?: string; to?: string }) {
        if (!scope) return []
        const window = resolveReportWindow("month", query.from, query.to)
        assertRangeAllowed(window, !!query.from)
        const conditions = filterConditions(scope, window, false, true)

        const [rows] = await db.execute(sql`
            SELECT r.departmentId AS departmentId, dep.name AS departmentName,
                DATE_FORMAT(r.periodStart, '%Y-%m') AS month, ${GROUP_METRICS}
            FROM (${runAggregateSql(conditions, scope, true)}) r
            JOIN ${departments} dep ON dep.id = r.departmentId
            GROUP BY r.departmentId, dep.name, month
            ORDER BY dep.name ASC, month ASC
        `)

        return (rows as unknown as MetricRow[]).map((r) => {
            const m = metricsOf(r)
            return {
                departmentId: String(r.departmentId),
                departmentName: String(r.departmentName),
                month: String(r.month),
                completionRate: m.completionRate,
                complianceRate: m.complianceRate,
                doneItems: m.doneItems,
                totalItems: m.totalItems,
                itemsDonePct: m.itemsDonePct,
                itemsDone: m.itemsDone,
                itemsApplicable: m.itemsApplicable,
                weightedGood: m.weightedGood,
                weightedScored: m.weightedScored,
                dueRuns: m.dueRuns,
                rankable: m.rankable,
            }
        })
    },

    async scoreRunsReport(scope: ChecklistReportScope | null, query: { from: string; to: string }) {
        const LIMIT = 60
        if (!scope) return { runs: [] as ScoreRun[], total: 0 }
        const window = resolveReportWindow("none", query.from, query.to)
        assertRangeAllowed(window, true)
        const conditions = filterConditions(scope, window, false, true)

        const [rows] = await db.execute(sql`
            SELECT r.id AS id, ci2.title AS title, st.name AS storeName, DATE_FORMAT(r.periodStart, '%Y-%m-%d') AS day,
                r.applicableItems AS applicableItems, r.doneItems AS doneItems,
                r.weightedScoredItems AS weightedScored, r.weightedGoodItems AS weightedGood,
                r.verificationStatus AS verificationStatus
            FROM (${runAggregateSql(conditions, scope)}) r
            JOIN ${checklistInstances} ci2 ON ci2.id = r.id
            JOIN ${stores} st ON st.id = r.storeId
            WHERE r.isDue = 1
            ORDER BY (r.doneItems / NULLIF(r.applicableItems, 0)) ASC, r.periodStart DESC, r.id ASC
            LIMIT ${LIMIT + 1}
        `)

        const all = (rows as unknown as MetricRow[]).map((r): ScoreRun => ({
            id: String(r.id),
            title: String(r.title),
            storeName: String(r.storeName),
            day: String(r.day),
            doneItems: n(r.doneItems),
            totalItems: n(r.applicableItems),
            completionRate: ROUND(n(r.doneItems), n(r.applicableItems)),
            complianceRate: ROUND(n(r.weightedGood), n(r.weightedScored)),
            verificationStatus: String(r.verificationStatus),
        }))
        return { runs: all.slice(0, LIMIT), total: all.length > LIMIT ? null : all.length }
    },
}
