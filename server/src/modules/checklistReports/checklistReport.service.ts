import ExcelJS from "exceljs"
import type { Response } from "express"
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/mysql-core"
import { db } from "../../config/db.js"
import { env } from "../../config/env.js"
import { departments, stores, users } from "../../db/schema/core.js"
import { checklistDefinitions } from "../../db/schema/checklistDefinition.js"
import { checklistInstanceAssignees, checklistInstanceItems, checklistInstances } from "../../db/schema/checklistInstance.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import { AppError } from "../../utils/AppError.js"
import { streamCsv, type CsvColumn } from "../../utils/csv.js"
import { runDeadlineMs } from "../checklistInstances/checklistRunEnd.js"
import { hasExtraDay, isIdleHolidayRun, loadOffDayRules, type OffDayRules, type RunAssignee } from "../scores/offDayRules.js"
import { metDeadlinePct, onTimeOfFinishedPct, pooledCompliancePct, runCompletionPct, tallyRuns, type RunOutcome, type RunTally } from "../scores/scoreFormulas.js"
import type { ChecklistPeriodQuery, ChecklistReportGrouping, ChecklistReportQuery } from "./checklistReport.validation.js"
import { buildBuckets, percentOf, type PeriodBucket, type PeriodBucketKind } from "./reportPeriods.js"
import { isAdminOrPc, isDepartmentHeadRole } from "../../utils/roles.js"
import { clockParts } from "../../utils/clock.js"
import { auditFractionSql, auditPassSql } from "../checklistInstances/auditScore.js"
import { personItemShare } from "./personItemShare.js"
import { countsIn, inTeamOf } from "../departments/departmentTeams.js"

export type ReportMetrics = {
    assigned: number
    completed: number
    completionPct: number | null
    onTime: number
    onTimePct: number | null
    onTimeOfFinishedPct: number | null
    metDeadlinePct: number | null
    due: number
    open: number
    missed: number
    submitted: number
    approved: number
    sentBack: number
    questionsDone: number
    notApplicable: number
    answersChecked: number
    answersRight: number
    compliancePct: number | null
    weightedGood: number
    weightedScored: number
    itemsDue: number
    itemsDone: number
}

export type PersonRow = ReportMetrics & {
    userId: string
    name: string
    role: string
    department: string
    store: string
    status: "Active" | "Left"
    sharedRuns: number
}

export type DepartmentRow = ReportMetrics & {
    departmentId: string | null
    department: string
    people: number
    sharedRuns: number
}

export type DefinitionRow = ReportMetrics & { definitionId: string; title: string; recurrence: string }
export type StorePersonRow = ReportMetrics & { userId: string; storeId: string }
export type StoreTotalRow = ReportMetrics & { storeId: string }

export type ChecklistReport = {
    from: string
    to: string
    generatedAt: string
    storeName: string | null
    departmentName: string | null
    departmentLocked: boolean
    people: PersonRow[]
    departments: DepartmentRow[]
    storePeople?: StorePersonRow[]
    storeTotals?: StoreTotalRow[]
    definitions?: DefinitionRow[]
    totals: ReportMetrics
    
    unassigned: ReportMetrics
    sharing: { runsWithSeveralAssignees: number; runsAcrossDepartments: number; runsWithoutAssignee: number }
    notes: string[]
}

export const REPORT_NOTES = [
    "A person is counted on every checklist assigned to them. A department, a store and the overall total count each checklist once, even when several people share it, so a department can differ from the sum of its people.",
    "Audits are not counted here. An audit has its own score, shown on the audit and in the submissions report.",
    "Checklists due = completed + missed. A checklist is due once its cutoff has passed or it is completed. One still open before its cutoff is shown as Open and is in no percentage.",
    "Completion % = completed / due. There is no partial credit for a checklist that is only partly filled.",
    "On time % = completed before the cutoff / completed. Met deadline % = completed before the cutoff / due, so a missed checklist counts against it. A checklist with no cutoff is due at the end of its day.",
    "Compliance % is pooled: the weighted good answers divided by the weighted checked answers (Answers checked counts each question once). A critical question counts double, for or against. It is never an average of people's percentages.",
    "Only completed questions with an accepted-answer rule are checked. A question a reviewer sent back counts as a failed check for the person who had done it, even if it was redone well, and even if it has no accepted-answer rule. Not applicable and waived questions are left out.",
    "A team check counts as one checked answer worth its score: each person's ticked items divided by the items on their list, averaged across the people checked (people marked not applicable are left out). 80% or more is a pass and counts as an answer right; in Compliance % a 64% team check adds 0.64 of a good answer.",
    "A person's Compliance % covers the answers credited to them on the checklists assigned to them (the same on their own card and in every list), a department's the answers credited to its people, and a store's and the overall total every checked answer on those checklists, whoever gave it.",
    "This report covers every kind of checklist (daily, weekly, monthly and one-time), so its totals can be higher than the daily-only Fill report. A checklist that has not opened yet, has no questions, or is a daily one left unfinished on a holiday (with no extra working day covering it) is not counted.",
]

export type PeriodCell = {
    itemsDue: number
    itemsDone: number
    completionPct: number | null
    questionsPct: number | null
    compliancePct: number | null
    answersChecked: number
    runsDue: number
    runsDone: number
    runsMissed: number
    runsOpen: number
    runsOnTime: number
    metDeadlinePct: number | null
    weightedGood: number
    weightedScored: number
}

export type PeriodRow = {
    id: string
    name: string
    detail: string
    left: boolean
    cells: Record<string, PeriodCell>
    total: PeriodCell
}

export type ChecklistPeriodReport = {
    by: "person" | "checklist"
    bucket: PeriodBucketKind
    from: string
    to: string
    buckets: PeriodBucket[]
    rows: PeriodRow[]
    totals: { cells: Record<string, PeriodCell>; total: PeriodCell }
    departmentLocked: boolean
    notes: string[]
}

export const PERIOD_NOTES = [
    "Audits are not counted here. An audit has its own score, shown on the audit and in the submissions report.",
    "Questions due counts every question in the checklists that ran in the period, so a daily checklist with 8 questions over 7 days is 56. A checklist that has not opened yet, has no questions, or is a daily one left on a holiday is not counted.",
    "Questions done counts answered questions and questions marked not applicable. Questions % = questions done / questions due.",
    "Completion % = checklists completed / checklists due, the same figure the score uses.",
    "By person: a checklist only one person fills counts in full for them. A shared checklist's questions are split: each person gets the questions they answered, plus an equal share of the ones still open or answered by someone not on the checklist, so the people's questions add up to the checklist total (shown to one decimal). Checklist counts are not split: a shared checklist counts once for each person on it, so Checklists due, Checklists done and Completion % do not add up across people. Compliance % uses the same rule as the Scores page and the other reports: pooled weighted good answers over checked answers, critical questions count double, sent-back questions count as failed, waived and not applicable ones are left out, and an audit adds its audit score.",
    "Weeks run Monday to Sunday, quarters are calendar quarters (Q1 is January to March) and years are calendar years, all in the organisation's time zone. A checklist is placed in the week, month, quarter or year its period starts in.",
]

const cellOf = (m: ReportMetrics): PeriodCell => ({
    itemsDue: m.itemsDue,
    itemsDone: m.itemsDone,
    completionPct: m.completionPct,
    questionsPct: percentOf(m.itemsDone, m.itemsDue),
    compliancePct: m.compliancePct,
    answersChecked: m.answersChecked,
    runsDue: m.due,
    runsDone: m.completed,
    runsMissed: m.missed,
    runsOpen: m.open,
    runsOnTime: m.onTime,
    metDeadlinePct: m.metDeadlinePct,
    weightedGood: m.weightedGood,
    weightedScored: m.weightedScored,
})

const emptyCell = (): PeriodCell => ({
    itemsDue: 0, itemsDone: 0, completionPct: null, questionsPct: null, compliancePct: null, answersChecked: 0,
    runsDue: 0, runsDone: 0, runsMissed: 0, runsOpen: 0, runsOnTime: 0, metDeadlinePct: null, weightedGood: 0, weightedScored: 0,
})

export const sumCells = (cells: readonly PeriodCell[]): PeriodCell => {
    const t = emptyCell()
    for (const c of cells) {
        t.itemsDue += c.itemsDue
        t.itemsDone += c.itemsDone
        t.answersChecked += c.answersChecked
        t.runsDue += c.runsDue
        t.runsDone += c.runsDone
        t.runsMissed += c.runsMissed
        t.runsOpen += c.runsOpen
        t.runsOnTime += c.runsOnTime
        t.weightedGood += c.weightedGood
        t.weightedScored += c.weightedScored
    }
    t.itemsDue = Math.round(t.itemsDue * 10) / 10
    t.itemsDone = Math.round(t.itemsDone * 10) / 10
    t.completionPct = percentOf(t.runsDone, t.runsDue)
    t.questionsPct = percentOf(t.itemsDone, t.itemsDue)
    t.compliancePct = pooledCompliancePct([{ weightedGood: t.weightedGood, weightedScored: t.weightedScored }])
    t.metDeadlinePct = metDeadlinePct(t.runsOnTime, t.runsDue)
    return t
}

const NO_DEPARTMENT_KEY = "__none__"
const NO_DEPARTMENT_LABEL = "No department"

const parentNotDeletedExpr = sql`(${checklistInstances.deletedAt} IS NULL AND NOT EXISTS (
    SELECT 1 FROM ${checklistDefinitions} d
    WHERE d.id = ${checklistInstances.definitionId} AND d.deletedAt IS NOT NULL
))`

const item = checklistInstanceItems

const boolScored = sql`(${item.itemType} IN ('YES_NO','PASS_FAIL') AND JSON_LENGTH(${item.acceptableAnswers}) > 0 AND ${item.booleanAnswer} IS NOT NULL)`
const textScored = sql`(${item.itemType} IN ('MULTIPLE_CHOICE','DROPDOWN') AND JSON_LENGTH(${item.acceptableAnswers}) > 0 AND ${item.textValue} IS NOT NULL AND ${item.textValue} <> '')`
const numScored = sql`(${item.itemType} IN ('NUMBER_ENTRY','RATING') AND (${item.acceptableMin} IS NOT NULL OR ${item.acceptableMax} IS NOT NULL) AND ${item.numericValue} IS NOT NULL)`

const sentBack = sql`(${item.sendBackCount} > 0 AND ${item.isNotApplicable} = 0 AND ${item.waivedAt} IS NULL)`
const ruleScored = sql`(${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${item.waivedAt} IS NULL AND (${boolScored} OR ${textScored} OR ${numScored}))`

const auditFraction = auditFractionSql(sql`${item.id}`)
const auditScored = sql`(CASE WHEN ${item.itemType} = 'AUDIT' AND ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${item.waivedAt} IS NULL THEN ${auditFraction} IS NOT NULL ELSE 0 END)`

export const scoredExpr = sql<number>`SUM(CASE WHEN ${sentBack} THEN 1 WHEN ${ruleScored} THEN 1 WHEN ${auditScored} THEN 1 ELSE 0 END)`
export const goodExpr = sql<number>`SUM(CASE
    WHEN ${item.waivedAt} IS NOT NULL THEN 0
    WHEN ${sentBack} THEN 0
    WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${boolScored} AND JSON_CONTAINS(${item.acceptableAnswers}, JSON_QUOTE(${item.booleanAnswer})) THEN 1
    WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${textScored} AND JSON_CONTAINS(${item.acceptableAnswers}, JSON_QUOTE(${item.textValue})) THEN 1
    WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${numScored}
        AND (${item.acceptableMin} IS NULL OR ${item.numericValue} >= ${item.acceptableMin})
        AND (${item.acceptableMax} IS NULL OR ${item.numericValue} <= ${item.acceptableMax}) THEN 1
    WHEN ${auditScored} AND ${auditPassSql(sql`${item.id}`, auditFraction)} THEN 1
    ELSE 0 END)`

const weightExpr = sql`(CASE WHEN ${item.isCritical} = 1 THEN 2 ELSE 1 END)`

/** A question that would be checked if it were answered: it has an acceptable answer, range or audit list. */
const checkableQuestion = sql`(
    (${item.itemType} IN ('YES_NO','PASS_FAIL','MULTIPLE_CHOICE','DROPDOWN') AND JSON_LENGTH(${item.acceptableAnswers}) > 0)
    OR (${item.itemType} IN ('NUMBER_ENTRY','RATING') AND (${item.acceptableMin} IS NOT NULL OR ${item.acceptableMax} IS NOT NULL))
    OR ${item.itemType} = 'AUDIT'
)`
/** A checkable question nobody answered. On a missed run it counts as checked and not OK (see `missedRunPenalty`). */
const unansweredCheckable = sql`(${item.isDone} = 0 AND ${item.isNotApplicable} = 0 AND ${item.waivedAt} IS NULL AND ${item.sendBackCount} = 0 AND ${checkableQuestion})`
/** The same "checkable, unanswered" test for raw SQL over an item alias (e.g. `ti`, `cii`), and the weight of such questions on a run. */
export const unansweredCheckableOn = (alias: string) => {
    const c = (col: string) => sql.raw(`${alias}.${col}`)
    return sql`(${c("isDone")} = 0 AND ${c("isNotApplicable")} = 0 AND ${c("waivedAt")} IS NULL AND ${c("sendBackCount")} = 0 AND (
        (${c("itemType")} IN ('YES_NO','PASS_FAIL','MULTIPLE_CHOICE','DROPDOWN') AND JSON_LENGTH(${c("acceptableAnswers")}) > 0)
        OR (${c("itemType")} IN ('NUMBER_ENTRY','RATING') AND (${c("acceptableMin")} IS NOT NULL OR ${c("acceptableMax")} IS NOT NULL))
        OR ${c("itemType")} = 'AUDIT'
    ))`
}
export const criticalWeightOn = (alias: string) => sql`(CASE WHEN ${sql.raw(`${alias}.isCritical`)} = 1 THEN 2 ELSE 1 END)`

export const unansweredCountExpr = sql<number>`COALESCE(SUM(CASE WHEN ${unansweredCheckable} THEN 1 ELSE 0 END), 0)`
export const unansweredWeightExpr = sql<number>`COALESCE(SUM(CASE WHEN ${unansweredCheckable} THEN ${weightExpr} ELSE 0 END), 0)`
const weightedScoredBody = sql`(CASE WHEN ${sentBack} THEN ${weightExpr} WHEN ${ruleScored} THEN ${weightExpr} WHEN ${auditScored} THEN ${weightExpr} ELSE 0 END)`
const weightedGoodBody = sql`(CASE
    WHEN ${item.waivedAt} IS NOT NULL THEN 0
    WHEN ${sentBack} THEN 0
    WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${boolScored} AND JSON_CONTAINS(${item.acceptableAnswers}, JSON_QUOTE(${item.booleanAnswer})) THEN ${weightExpr}
    WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${textScored} AND JSON_CONTAINS(${item.acceptableAnswers}, JSON_QUOTE(${item.textValue})) THEN ${weightExpr}
    WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 AND ${numScored}
        AND (${item.acceptableMin} IS NULL OR ${item.numericValue} >= ${item.acceptableMin})
        AND (${item.acceptableMax} IS NULL OR ${item.numericValue} <= ${item.acceptableMax}) THEN ${weightExpr}
    WHEN ${auditScored} THEN ${weightExpr} * ${auditFraction}
    ELSE 0 END)`
export const weightedScoredExpr = sql<number>`SUM(${weightedScoredBody})`
export const weightedGoodExpr = sql<number>`SUM(${weightedGoodBody})`

/**
 * An audit's marks, the same way the app shows them (the client's pointsScore.ts): a rating is worth its scale and
 * every other question with a good answer is worth one mark. An open question earns nothing, a team check earns its
 * share of the mark, and N/A or waived questions are left out of both sides.
 */
const counted = sql`(${item.isNotApplicable} = 0 AND ${item.waivedAt} IS NULL)`
const isRating = sql`${item.itemType} = 'RATING'`
const ruleGood = sql`(
    (${boolScored} AND JSON_CONTAINS(${item.acceptableAnswers}, JSON_QUOTE(${item.booleanAnswer})))
    OR (${textScored} AND JSON_CONTAINS(${item.acceptableAnswers}, JSON_QUOTE(${item.textValue})))
    OR (${numScored} AND (${item.acceptableMin} IS NULL OR ${item.numericValue} >= ${item.acceptableMin})
        AND (${item.acceptableMax} IS NULL OR ${item.numericValue} <= ${item.acceptableMax}))
)`
export const marksMaxExpr = sql<number>`COALESCE(SUM(CASE
    WHEN NOT ${counted} THEN 0
    WHEN ${isRating} THEN GREATEST(COALESCE(${item.ratingScale}, 0), 0)
    WHEN ${checkableQuestion} THEN 1
    ELSE 0 END), 0)`
export const marksEarnedExpr = sql<number>`COALESCE(SUM(CASE
    WHEN NOT ${counted} OR ${item.isDone} = 0 THEN 0
    WHEN ${isRating} THEN LEAST(GREATEST(COALESCE(${item.numericValue}, 0), 0), GREATEST(COALESCE(${item.ratingScale}, 0), 0))
    WHEN ${item.itemType} = 'AUDIT' THEN COALESCE(${auditFraction}, 0)
    WHEN ${ruleGood} THEN 1
    ELSE 0 END), 0)`

/** Whether the credited person is in this department or one that reports to it. */
const creditedToDepartment = (departmentId: string) => sql`EXISTS (
    SELECT 1 FROM ${users} cu
    WHERE cu.id = (CASE WHEN ${item.sendBackCount} > 0 AND ${item.sentBackFrom} IS NOT NULL THEN ${item.sentBackFrom} ELSE ${item.completedBy} END)
      AND ${inTeamOf(sql`cu.departmentId`, departmentId)}
)`
export const weightedScoredForDepartment = (departmentId: string) => sql<number>`SUM(CASE WHEN ${creditedToDepartment(departmentId)} THEN ${weightedScoredBody} ELSE 0 END)`
export const weightedGoodForDepartment = (departmentId: string) => sql<number>`SUM(CASE WHEN ${creditedToDepartment(departmentId)} THEN ${weightedGoodBody} ELSE 0 END)`

const creditedUser = sql<string | null>`(CASE WHEN ${item.sendBackCount} > 0 AND ${item.sentBackFrom} IS NOT NULL THEN ${item.sentBackFrom} ELSE ${item.completedBy} END)`

export type RunRow = {
    id: string
    definitionId: string
    title: string
    storeId: string
    recurrence: string
    periodStart: Date
    periodEnd: Date
    cutoffTime: string | null
    opensTime: string | null
    staysOpen: boolean
    verificationStatus: string
    rejectionCount: number
    submittedAt: Date | null
    total: number
    done: number
    lastDoneAt: Date | null
    completedFirstAt: Date | null
    assigneeCount: number
    departmentSpan: number
    unansweredCount: number
    unansweredWeight: number
}

export type RunFlags = RunOutcome & {
    skip: boolean; storeId: string; definitionId: string; title: string; recurrence: string; assigneeCount: number; departmentSpan: number; itemsTotal: number; itemsDone: number
    /** Checkable questions left unanswered; they count against compliance only when the run was missed. */
    unansweredCount: number; unansweredWeight: number
}

export const runSelect = {
    id: checklistInstances.id,
    definitionId: checklistInstances.definitionId,
    title: checklistInstances.title,
    storeId: checklistInstances.storeId,
    recurrence: checklistInstances.recurrence,
    periodStart: checklistInstances.periodStart,
    periodEnd: checklistInstances.periodEnd,
    cutoffTime: checklistInstances.cutoffTime,
    opensTime: checklistInstances.opensTime,
    staysOpen: checklistInstances.staysOpen,
    verificationStatus: checklistInstances.verificationStatus,
    rejectionCount: checklistInstances.rejectionCount,
    submittedAt: checklistInstances.submittedAt,
    total: sql<number>`COUNT(${item.id})`,
    done: sql<number>`COALESCE(SUM(${item.isDone}), 0)`,
    lastDoneAt: sql<Date | null>`MAX(${item.completedAt})`.mapWith(item.completedAt),
    completedFirstAt: checklistInstances.completedFirstAt,
    assigneeCount: sql<number>`(SELECT COUNT(*) FROM ${checklistInstanceAssignees} ac WHERE ac.instanceId = ${checklistInstances.id})`,
    departmentSpan: sql<number>`(SELECT COUNT(DISTINCT COALESCE(dd.reportsToId, du.departmentId, '__none__')) FROM ${checklistInstanceAssignees} da INNER JOIN ${users} du ON du.id = da.userId LEFT JOIN ${departments} dd ON dd.id = du.departmentId WHERE da.instanceId = ${checklistInstances.id})`,
    unansweredCount: unansweredCountExpr,
    unansweredWeight: unansweredWeightExpr,
}
export const runGroupBy = [
    checklistInstances.id, checklistInstances.definitionId, checklistInstances.title, checklistInstances.storeId, checklistInstances.recurrence, checklistInstances.periodStart,
    checklistInstances.periodEnd, checklistInstances.cutoffTime, checklistInstances.opensTime, checklistInstances.verificationStatus, checklistInstances.rejectionCount,
    checklistInstances.submittedAt, checklistInstances.completedFirstAt, checklistInstances.staysOpen,
] as const

export type RunFlagContext = {
    offDayRules: OffDayRules
    assigneesByRun: Map<string, RunAssignee[]>
    offsetMs: number
    now: number
    /** Counts a run from the day it opens for filling, not only from its due day, even when that day is a holiday. */
    fromOpening?: boolean
}

export const runFlagsOf = (r: RunRow, ctx: RunFlagContext): RunFlags => {
    const { offDayRules, assigneesByRun, offsetMs, now, fromOpening = false } = ctx
    const total = Number(r.total)
    const done = Number(r.done)
    const complete = total > 0 && done === total
    const deadline = runDeadlineMs(r, offsetMs / 60_000)
    const status = r.verificationStatus
    let opensAt = r.periodStart.getTime() - offsetMs
    if (r.opensTime) {
        const [oh, om] = clockParts(r.opensTime)
        opensAt += (oh * 60 + om) * 60_000
    }
    const date = r.periodStart.toISOString().slice(0, 10)
    const idleHoliday = isIdleHolidayRun(offDayRules, { date, recurrence: r.recurrence, complete, storeId: r.storeId, staysOpen: r.staysOpen }, hasExtraDay(offDayRules, date) ? assigneesByRun.get(r.id) ?? [] : [])
    const skip = total === 0 || (idleHoliday && !(fromOpening && now < deadline)) || (!fromOpening && done === 0 && opensAt > now)
    return {
        id: r.id,
        storeId: r.storeId,
        definitionId: r.definitionId,
        title: r.title,
        recurrence: r.recurrence,
        assigneeCount: Number(r.assigneeCount),
        departmentSpan: Number(r.departmentSpan),
        itemsTotal: total,
        itemsDone: done,
        unansweredCount: Number(r.unansweredCount ?? 0),
        unansweredWeight: Number(r.unansweredWeight ?? 0),
        skip,
        complete,
        onTime: complete && (() => { const doneAt = r.completedFirstAt ?? r.lastDoneAt; return !doneAt || doneAt.getTime() <= deadline })(),
        missed: !complete && now >= deadline,
        submitted: r.submittedAt != null || status === "PENDING_APPROVAL" || status === "APPROVED",
        approved: status === "APPROVED",
        sentBack: r.rejectionCount > 0,
    }
}

export const loadExtraDayAssignees = async (runs: readonly Pick<RunRow, "id" | "periodStart">[], rules: OffDayRules): Promise<Map<string, RunAssignee[]>> => {
    const ids = runs.filter((r) => hasExtraDay(rules, r.periodStart.toISOString().slice(0, 10))).map((r) => r.id)
    const map = new Map<string, RunAssignee[]>()
    if (!ids.length) return map
    const rows = await db
        .select({ instanceId: checklistInstanceAssignees.instanceId, id: users.id, departmentId: users.departmentId, storeId: users.storeId })
        .from(checklistInstanceAssignees)
        .innerJoin(users, eq(users.id, checklistInstanceAssignees.userId))
        .where(inArray(checklistInstanceAssignees.instanceId, ids))
    for (const a of rows) {
        const entry = { id: a.id, departmentId: a.departmentId, storeId: a.storeId }
        const list = map.get(a.instanceId)
        if (list) list.push(entry)
        else map.set(a.instanceId, [entry])
    }
    return map
}

const emptyItemAcc = () => ({ done: 0, na: 0, scored: 0, good: 0, wScored: 0, wGood: 0 })
type ItemAcc = ReturnType<typeof emptyItemAcc>

/**
 * What a missed run takes off compliance: each checkable question nobody answered counts as checked and not OK,
 * so missing checklists lowers compliance instead of leaving it at the score of the few that were filled.
 */
export const missedRunPenalty = (f: Pick<RunFlags, "missed" | "complete" | "unansweredCount" | "unansweredWeight">): ItemAcc | null =>
    f.missed && !f.complete && f.unansweredCount > 0
        ? { done: 0, na: 0, scored: f.unansweredCount, good: 0, wScored: f.unansweredWeight, wGood: 0 }
        : null

const addItems = (into: ItemAcc, from: ItemAcc) => {
    into.done += from.done
    into.na += from.na
    into.scored += from.scored
    into.good += from.good
    into.wScored += from.wScored
    into.wGood += from.wGood
}

export const runItemCounts = (runs: Iterable<Pick<RunFlags, "id" | "itemsTotal" | "itemsDone">>): { itemsDue: number; itemsDone: number } => {
    const seen = new Set<string>()
    let itemsDue = 0
    let itemsDone = 0
    for (const r of runs) {
        if (seen.has(r.id)) continue
        seen.add(r.id)
        itemsDue += r.itemsTotal
        itemsDone += r.itemsDone
    }
    return { itemsDue, itemsDone }
}

const toMetrics = (runs: readonly RunFlags[], i: ItemAcc): ReportMetrics => ({ ...tallyMetrics(tallyRuns(runs), i), ...runItemCounts(runs) })

const tallyMetrics = (r: RunTally, i: ItemAcc): Omit<ReportMetrics, "itemsDue" | "itemsDone"> => ({
    assigned: r.assigned,
    completed: r.completed,
    completionPct: runCompletionPct(r),
    onTime: r.onTime,
    onTimePct: onTimeOfFinishedPct(r.onTime, r.completed),
    onTimeOfFinishedPct: onTimeOfFinishedPct(r.onTime, r.completed),
    metDeadlinePct: metDeadlinePct(r.onTime, r.due),
    due: r.due,
    open: r.open,
    missed: r.missed,
    submitted: r.submitted,
    approved: r.approved,
    sentBack: r.sentBack,
    questionsDone: i.done,
    notApplicable: i.na,
    answersChecked: i.scored,
    answersRight: Math.round(i.good * 10) / 10,
    compliancePct: pooledCompliancePct([{ weightedGood: i.wGood, weightedScored: i.wScored }]),
    weightedGood: i.wGood,
    weightedScored: i.wScored,
})

const byCompletionThenName = (a: { completionPct: number | null }, b: { completionPct: number | null }, an: string, bn: string) =>
    (a.completionPct ?? 101) - (b.completionPct ?? 101) || an.localeCompare(bn)

const resolveDepartmentScope = (user: AccessTokenPayload, requested?: string): { departmentId?: string; locked: boolean } => {
    if (isAdminOrPc(user.role)) return { departmentId: requested, locked: false }
    if (isDepartmentHeadRole(user.role)) {
        return { departmentId: user.departmentId ?? "no-department", locked: true }
    }
    throw AppError.forbidden()
}

type ReportWindow = { from: string; to: string }
type ReportScope = Pick<ChecklistReportQuery, "storeId" | "departmentId" | "groupBy"> & { recurrence?: string }
type ReportOptions = { byStore?: boolean; byDefinition?: boolean }

export const checklistReportService = {

    async periods(user: AccessTokenPayload, query: ChecklistPeriodQuery): Promise<ChecklistPeriodReport> {
        const buckets = buildBuckets(query.bucket, query.from, query.to)
        const byChecklist = query.by === "checklist"
        const rows = new Map<string, Omit<PeriodRow, "total">>()
        const bucketTotals: Record<string, PeriodCell> = {}
        let departmentLocked = false
        const reports = await checklistReportService.buildWindows(
            user,
            { storeId: query.storeId, departmentId: query.departmentId, groupBy: byChecklist ? "department" : "person" },
            buckets,
            undefined,
            { byDefinition: byChecklist },
        )
        for (const [index, b] of buckets.entries()) {
            const report = reports[index]!
            departmentLocked = report.departmentLocked
            bucketTotals[b.key] = cellOf(report.totals)
            const add = (id: string, name: string, detail: string, left: boolean, m: ReportMetrics) => {
                const row = rows.get(id) ?? { id, name, detail, left, cells: {} }
                row.name = name
                row.detail = detail
                row.cells[b.key] = cellOf(m)
                rows.set(id, row)
            }
            if (byChecklist) {
                for (const d of report.definitions ?? []) add(d.definitionId, d.title, d.recurrence, false, d)
            } else {
                for (const p of report.people) add(p.userId, p.name, [p.department, p.store].filter(Boolean).join(", "), p.status === "Left", p)
            }
        }
        const out: PeriodRow[] = [...rows.values()]
            .map((r) => ({ ...r, total: sumCells(Object.values(r.cells)) }))
            .sort((a, b) => (a.total.completionPct ?? 101) - (b.total.completionPct ?? 101) || a.name.localeCompare(b.name))
        return {
            by: query.by,
            bucket: query.bucket,
            from: query.from,
            to: query.to,
            buckets,
            rows: out,
            totals: { cells: bucketTotals, total: sumCells(Object.values(bucketTotals)) },
            departmentLocked,
            notes: PERIOD_NOTES,
        }
    },

    async build(user: AccessTokenPayload, query: ReportScope & ReportWindow, onlyUserId?: string, options: ReportOptions = {}): Promise<ChecklistReport> {
        const [report] = await checklistReportService.buildWindows(user, query, [{ from: query.from, to: query.to }], onlyUserId, options)
        return report!
    },

    /** One report per window from a single load, so a 7-day trend costs the same queries as one day. */
    async buildWindows(
        user: AccessTokenPayload,
        query: ReportScope,
        windows: readonly ReportWindow[],
        onlyUserId?: string,
        options: ReportOptions = {},
    ): Promise<ChecklistReport[]> {
        if (!windows.length) return []
        const wantStores = options.byStore === true
        const wantDefinitions = options.byDefinition === true
        const { departmentId, locked } = onlyUserId ? { departmentId: undefined, locked: false } : resolveDepartmentScope(user, query.departmentId)
        const { storeId, groupBy } = query
        const from = windows.reduce((min, w) => (w.from < min ? w.from : min), windows[0]!.from)
        const to = windows.reduce((max, w) => (w.to > max ? w.to : max), windows[0]!.to)
        const offsetMs = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000
        const now = Date.now()

    
        const runConditions = [
            gte(checklistInstances.periodStart, new Date(`${from}T00:00:00.000Z`)),
            lte(checklistInstances.periodStart, new Date(`${to}T00:00:00.000Z`)),
            parentNotDeletedExpr,
            // An audit has its own score, so no checklist figure counts it.
            eq(checklistInstances.scoringMode, "RULE"),
        ]
        if (storeId) runConditions.push(eq(checklistInstances.storeId, storeId))
        if (query.recurrence) runConditions.push(sql`${checklistInstances.recurrence} = ${query.recurrence}`)
        if (onlyUserId) {
            runConditions.push(sql`EXISTS (
                SELECT 1 FROM ${checklistInstanceAssignees} a3
                WHERE a3.instanceId = ${checklistInstances.id} AND a3.userId = ${onlyUserId}
            )`)
        }
        if (departmentId) {
            runConditions.push(sql`EXISTS (
                SELECT 1 FROM ${checklistInstanceAssignees} a2
                INNER JOIN ${users} u2 ON u2.id = a2.userId
                WHERE a2.instanceId = ${checklistInstances.id} AND ${inTeamOf(sql`u2.departmentId`, departmentId)}
            )`)
        }
        const runWhere = and(...runConditions)

        const [allRuns, allAssignees, departmentRows, storeRows, offDayRules] = await Promise.all([
            db.select(runSelect)
                .from(checklistInstances)
                .leftJoin(item, eq(item.instanceId, checklistInstances.id))
                .where(runWhere)
                .groupBy(...runGroupBy),
            db.select({
                instanceId: checklistInstanceAssignees.instanceId,
                userId: users.id,
                firstName: users.firstName,
                lastName: users.lastName,
                role: users.role,
                departmentId: users.departmentId,
                storeId: users.storeId,
                isActive: users.isActive,
                instanceStoreId: checklistInstances.storeId,
            })
                .from(checklistInstanceAssignees)
                .innerJoin(checklistInstances, eq(checklistInstances.id, checklistInstanceAssignees.instanceId))
                .innerJoin(users, eq(users.id, checklistInstanceAssignees.userId))
                .where(and(runWhere, departmentId ? inTeamOf(users.departmentId, departmentId) : undefined, onlyUserId ? eq(users.id, onlyUserId) : undefined)),
            db.select({ id: departments.id, name: departments.name, reportsToId: departments.reportsToId }).from(departments),
            db.select({ id: stores.id, name: stores.name }).from(stores),
            loadOffDayRules(from, to),
        ])

        const departmentNames = new Map(departmentRows.map((d) => [d.id, d.name]))
        const storeNames = new Map(storeRows.map((s) => [s.id, s.name]))
        const homeOf = new Map(departmentRows.map((d) => [d.id, countsIn(d, { departmentId, storeId })]))
        const deptKeyOf = (id: string | null) => (id && homeOf.get(id)) ?? NO_DEPARTMENT_KEY

        const assigneesByRun = await loadExtraDayAssignees(allRuns, offDayRules)
        const flagCtx: RunFlagContext = { offDayRules, assigneesByRun, offsetMs, now }

        const cu = alias(users, "cu")
        const itemWhere = and(runWhere, sql`(${item.isDone} = 1 OR ${item.sendBackCount} > 0)`)
        const itemMetrics = {
            done: sql<number>`SUM(CASE WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 0 THEN 1 ELSE 0 END)`,
            na: sql<number>`SUM(CASE WHEN ${item.isDone} = 1 AND ${item.isNotApplicable} = 1 THEN 1 ELSE 0 END)`,
            scored: scoredExpr,
            good: goodExpr,
            wScored: weightedScoredExpr,
            wGood: weightedGoodExpr,
        }
        const allItems = await db.select({ instanceId: item.instanceId, userId: creditedUser, deptId: cu.departmentId, ...itemMetrics })
            .from(item)
            .innerJoin(checklistInstances, eq(checklistInstances.id, item.instanceId))
            .leftJoin(cu, sql`${cu.id} = ${creditedUser}`)
            .where(itemWhere)
            .groupBy(item.instanceId, creditedUser, cu.departmentId)
        const itemAcc = (r: { done: unknown; na: unknown; scored: unknown; good: unknown; wScored: unknown; wGood: unknown }): ItemAcc => ({
            done: Number(r.done), na: Number(r.na), scored: Number(r.scored), good: Number(r.good), wScored: Number(r.wScored), wGood: Number(r.wGood),
        })
        const addTo = (map: Map<string, ItemAcc>, key: string, acc: ItemAcc) => {
            const into = map.get(key) ?? emptyItemAcc()
            addItems(into, acc)
            map.set(key, into)
        }

        const shape = ({ from, to }: ReportWindow): ChecklistReport => {
            const start = Date.parse(`${from}T00:00:00.000Z`)
            const end = Date.parse(`${to}T00:00:00.000Z`)
            const runRows = allRuns.filter((r) => r.periodStart.getTime() >= start && r.periodStart.getTime() <= end)
            const flagsByRun = new Map<string, RunFlags>(runRows.map((r) => [r.id, runFlagsOf(r, flagCtx)]))
            const countedRuns = [...flagsByRun.values()].filter((f) => !f.skip)
            const assigneeRows = allAssignees.filter((a) => flagsByRun.has(a.instanceId))
            const itemRows = allItems.filter((r) => flagsByRun.has(r.instanceId))

            const assignedKeys = new Set(assigneeRows.map((a) => `${a.instanceId}|${a.userId}`))

            type Person = { row: (typeof assigneeRows)[number]; runs: RunFlags[]; items: ItemAcc; shared: Set<string> }
            const peopleById = new Map<string, Person>()
            type Dept = { runs: RunFlags[]; items: ItemAcc; people: Set<string>; shared: Set<string> }
            const deptByKey = new Map<string, Dept>()

            for (const a of assigneeRows) {
                const flags = flagsByRun.get(a.instanceId)
                if (!flags || flags.skip) continue
                let person = peopleById.get(a.userId)
                if (!person) {
                    person = { row: a, runs: [], items: emptyItemAcc(), shared: new Set() }
                    peopleById.set(a.userId, person)
                }
                person.runs.push(flags)
                if (flags.assigneeCount > 1) person.shared.add(flags.id)

                const key = deptKeyOf(a.departmentId)
                let dept = deptByKey.get(key)
                if (!dept) {
                    dept = { runs: [], items: emptyItemAcc(), people: new Set(), shared: new Set() }
                    deptByKey.set(key, dept)
                }
                dept.people.add(a.userId)
                dept.runs.push(flags)
                if (flags.departmentSpan > 1) dept.shared.add(flags.id)
            }

            type StorePerson = { userId: string; storeId: string; runs: RunFlags[]; items: ItemAcc }
            const storePeople = new Map<string, StorePerson>()
            const storeRuns = new Map<string, RunFlags[]>()
            const storeTotalItems = new Map<string, ItemAcc>()
            if (wantStores) {
                for (const f of countedRuns) {
                    const list = storeRuns.get(f.storeId)
                    if (list) list.push(f)
                    else storeRuns.set(f.storeId, [f])
                }
                for (const a of assigneeRows) {
                    const flags = flagsByRun.get(a.instanceId)
                    if (!flags || flags.skip || !a.instanceStoreId) continue
                    const key = `${a.instanceStoreId}|${a.userId}`
                    let entry = storePeople.get(key)
                    if (!entry) {
                        entry = { userId: a.userId, storeId: a.instanceStoreId, runs: [], items: emptyItemAcc() }
                        storePeople.set(key, entry)
                    }
                    entry.runs.push(flags)
                }
            }

            type DefinitionAcc = { title: string; recurrence: string; runs: RunFlags[] }
            const definitionRuns = new Map<string, DefinitionAcc>()
            const definitionItems = new Map<string, ItemAcc>()
            if (wantDefinitions) {
                for (const f of countedRuns) {
                    const d = definitionRuns.get(f.definitionId)
                    if (d) { d.runs.push(f); d.title = f.title }
                    else definitionRuns.set(f.definitionId, { title: f.title, recurrence: f.recurrence, runs: [f] })
                }
            }

            const totalItems = emptyItemAcc()
            const unassignedItems = emptyItemAcc()
            const answeredByPerson = new Map<string, number>()
            const answeredByAssignees = new Map<string, number>()
            for (const r of itemRows) {
                const flags = flagsByRun.get(r.instanceId)
                if (!flags || flags.skip) continue
                const acc = itemAcc(r)
                const assignedHere = !!r.userId && assignedKeys.has(`${r.instanceId}|${r.userId}`)
                if (assignedHere) {
                    const answered = acc.done + acc.na
                    const key = `${r.instanceId}|${r.userId}`
                    answeredByPerson.set(key, (answeredByPerson.get(key) ?? 0) + answered)
                    answeredByAssignees.set(r.instanceId, (answeredByAssignees.get(r.instanceId) ?? 0) + answered)
                }
                const inTotals = departmentId ? deptKeyOf(r.deptId) === departmentId : onlyUserId ? r.userId === onlyUserId : true
                if (inTotals) {
                    addItems(totalItems, acc)
                    if (wantDefinitions) addTo(definitionItems, flags.definitionId, acc)
                }
                if (flags.assigneeCount === 0) addItems(unassignedItems, acc)
                if (wantStores) {
                    addTo(storeTotalItems, flags.storeId, acc)
                    const entry = assignedHere ? storePeople.get(`${flags.storeId}|${r.userId}`) : undefined
                    if (entry) addItems(entry.items, acc)
                }
                if (!r.userId) continue
                const person = assignedHere ? peopleById.get(r.userId) : undefined
                if (person) addItems(person.items, acc)
                const dept = deptByKey.get(deptKeyOf(r.deptId))
                if (dept) addItems(dept.items, acc)
            }

            const assigneesByInstance = new Map<string, (typeof assigneeRows)[number][]>()
            for (const a of assigneeRows) {
                const list = assigneesByInstance.get(a.instanceId)
                if (list) list.push(a)
                else assigneesByInstance.set(a.instanceId, [a])
            }
            for (const flags of countedRuns) {
                const penalty = missedRunPenalty(flags)
                if (!penalty) continue
                const runAssignees = assigneesByInstance.get(flags.id) ?? []
                // assigneeRows are already narrowed to the department or person asked for.
                const inTotals = departmentId || onlyUserId ? runAssignees.length > 0 : true
                if (inTotals) {
                    addItems(totalItems, penalty)
                    if (wantDefinitions) addTo(definitionItems, flags.definitionId, penalty)
                }
                if (flags.assigneeCount === 0) addItems(unassignedItems, penalty)
                if (wantStores) addTo(storeTotalItems, flags.storeId, penalty)
                const chargedDepartments = new Set<string>()
                for (const a of runAssignees) {
                    const person = peopleById.get(a.userId)
                    if (person) addItems(person.items, penalty)
                    if (wantStores) {
                        const entry = storePeople.get(`${flags.storeId}|${a.userId}`)
                        if (entry) addItems(entry.items, penalty)
                    }
                    const key = deptKeyOf(a.departmentId)
                    if (chargedDepartments.has(key)) continue
                    chargedDepartments.add(key)
                    const dept = deptByKey.get(key)
                    if (dept) addItems(dept.items, penalty)
                }
            }

            const wantPeople = groupBy === "person" || groupBy === "both"
            const wantDepartments = groupBy === "department" || groupBy === "both"

            const people: PersonRow[] = wantPeople
                ? [...peopleById.values()].map((p): PersonRow => ({
                    userId: p.row.userId,
                    name: `${p.row.firstName} ${p.row.lastName ?? ""}`.trim(),
                    role: p.row.role,
                    department: p.row.departmentId ? departmentNames.get(p.row.departmentId) ?? NO_DEPARTMENT_LABEL : NO_DEPARTMENT_LABEL,
                    store: p.row.storeId ? storeNames.get(p.row.storeId) ?? "" : "",
                    status: p.row.isActive ? "Active" : "Left",
                    sharedRuns: p.shared.size,
                    ...toMetrics(p.runs, p.items),
                    ...personItemShare(
                        p.runs,
                        (runId) => answeredByPerson.get(`${runId}|${p.row.userId}`) ?? 0,
                        (runId) => answeredByAssignees.get(runId) ?? 0,
                    ),
                })).sort((a, b) => byCompletionThenName(a, b, a.name, b.name))
                : []

            const departmentsOut: DepartmentRow[] = wantDepartments
                ? [...deptByKey.entries()].map(([key, d]): DepartmentRow => ({
                    departmentId: key === NO_DEPARTMENT_KEY ? null : key,
                    department: key === NO_DEPARTMENT_KEY ? NO_DEPARTMENT_LABEL : departmentNames.get(key) ?? NO_DEPARTMENT_LABEL,
                    people: d.people.size,
                    sharedRuns: d.shared.size,
                    ...toMetrics(d.runs, d.items),
                })).sort((a, b) => byCompletionThenName(a, b, a.department, b.department))
                : []

            return {
                from,
                to,
                generatedAt: new Date().toISOString(),
                storeName: storeId ? storeNames.get(storeId) ?? null : null,
                departmentName: departmentId ? departmentNames.get(departmentId) ?? null : null,
                departmentLocked: locked,
                people,
                departments: departmentsOut,
                storePeople: wantStores
                    ? [...storePeople.values()].map((p): StorePersonRow => ({ userId: p.userId, storeId: p.storeId, ...toMetrics(p.runs, p.items) }))
                    : undefined,
                storeTotals: wantStores
                    ? [...storeRuns.entries()].map(([id, runs]): StoreTotalRow => ({ storeId: id, ...toMetrics(runs, storeTotalItems.get(id) ?? emptyItemAcc()) }))
                    : undefined,
                definitions: wantDefinitions
                    ? [...definitionRuns.entries()]
                        .map(([id, d]): DefinitionRow => ({ definitionId: id, title: d.title, recurrence: d.recurrence, ...toMetrics(d.runs, definitionItems.get(id) ?? emptyItemAcc()) }))
                        .sort((a, b) => a.title.localeCompare(b.title))
                    : undefined,
                totals: toMetrics(countedRuns, totalItems),
                unassigned: toMetrics(countedRuns.filter((f) => f.assigneeCount === 0), unassignedItems),
                sharing: {
                    runsWithSeveralAssignees: countedRuns.filter((f) => f.assigneeCount > 1).length,
                    runsAcrossDepartments: countedRuns.filter((f) => f.departmentSpan > 1).length,
                    runsWithoutAssignee: countedRuns.filter((f) => f.assigneeCount === 0).length,
                },
                notes: REPORT_NOTES,
            }
        }
        return windows.map(shape)
    },
}

type ColumnDef = CsvColumn & { width: number; tone?: boolean }

const METRIC_COLUMNS: ColumnDef[] = [
    { key: "completionPct", label: "Completion %", width: 14, tone: true },
    { key: "compliancePct", label: "Compliance %", width: 14, tone: true },
]

export const PERSON_COLUMNS: ColumnDef[] = [
    { key: "name", label: "Name", width: 26 },
    { key: "role", label: "Role", width: 12 },
    { key: "department", label: "Department", width: 22 },
    { key: "store", label: "Store", width: 22 },
    { key: "status", label: "Status", width: 10 },
    ...METRIC_COLUMNS,
]

export const DEPARTMENT_COLUMNS: ColumnDef[] = [
    { key: "department", label: "Department", width: 26 },
    { key: "people", label: "People", width: 10 },
    ...METRIC_COLUMNS,
]

const exportColumns = (grouping: "person" | "department") => (grouping === "department" ? DEPARTMENT_COLUMNS : PERSON_COLUMNS)

export const csvGrouping = (groupBy: ChecklistReportGrouping): "person" | "department" => (groupBy === "department" ? "department" : "person")

// Whole-number percentages for exports. Keeps 100 and 0 only for their exact values.
export const wholePctCell = (value: number): number => {
    const r = Math.round(value)
    if (value < 100 && r >= 100) return 99
    if (value > 0 && r <= 0) return 1
    return r
}

const exportRow = (row: Record<string, unknown>, columns: ColumnDef[]): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...row }
    for (const c of columns) {
        const v = row[c.key]
        if (c.tone && typeof v === "number") out[c.key] = wholePctCell(v)
    }
    return out
}

export const streamReportCsv = async (res: Response, report: ChecklistReport, grouping: "person" | "department") => {
    const columns = exportColumns(grouping)
    const rows: Record<string, unknown>[] = grouping === "department" ? report.departments : report.people
    async function* iterate() {
        for (const row of rows) yield exportRow(row, columns)
    }
    await streamCsv(res, iterate(), columns)
}

const TONE_FILL = { good: "FFD1FAE5", warn: "FFFEF3C7", bad: "FFFEE2E2" } as const
const toneFor = (value: number) => (value >= 80 ? TONE_FILL.good : value >= 50 ? TONE_FILL.warn : TONE_FILL.bad)

const addSheet = (
    workbook: ExcelJS.Workbook,
    name: string,
    title: string,
    report: ChecklistReport,
    columns: ColumnDef[],
    rows: Record<string, unknown>[],
) => {
    const sheet = workbook.addWorksheet(name)
    columns.forEach((c, i) => { sheet.getColumn(i + 1).width = c.width })

    const generated = new Date(report.generatedAt)
    const generatedLocal = new Date(generated.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000)
        .toISOString().slice(0, 16).replace("T", " ")
    sheet.addRow([title]).font = { bold: true, size: 14 }
    sheet.addRow([`Period: ${report.from} to ${report.to}`])
    sheet.addRow([`Store: ${report.storeName ?? "All stores"}    Department: ${report.departmentName ?? "All departments"}`])
    const offsetMin = env.CHECKLIST_TIMEZONE_OFFSET_MINUTES
    const zone = `UTC${offsetMin < 0 ? "-" : "+"}${String(Math.floor(Math.abs(offsetMin) / 60)).padStart(2, "0")}:${String(Math.abs(offsetMin) % 60).padStart(2, "0")}`
    sheet.addRow([`Generated: ${generatedLocal} (${zone})`])
    sheet.addRow([])

    const headerRow = sheet.addRow(columns.map((c) => c.label))
    headerRow.font = { bold: true }
    headerRow.alignment = { vertical: "middle", wrapText: true }
    headerRow.height = 32
    headerRow.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } }
        cell.border = { bottom: { style: "thin" } }
    })
    sheet.views = [{ state: "frozen", ySplit: headerRow.number, xSplit: 1 }]

    for (const source of rows) {
        const row = exportRow(source, columns)
        const excelRow = sheet.addRow(columns.map((c) => row[c.key] ?? null))
        columns.forEach((c, i) => {
            if (!c.tone) return
            const value = row[c.key]
            if (typeof value === "number") excelRow.getCell(i + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: toneFor(value) } }
        })
    }
    if (!rows.length) sheet.addRow(["No checklists ran in this period"])

    sheet.addRow([])
    sheet.addRow(["Notes"]).font = { bold: true }
    for (const note of report.notes) sheet.addRow([note])
}

export const writeReportXlsx = async (res: Response, report: ChecklistReport, groupBy: ChecklistReportGrouping) => {
    const workbook = new ExcelJS.Workbook()
    workbook.created = new Date(report.generatedAt)
    if (groupBy === "person" || groupBy === "both") {
        addSheet(workbook, "People", "Checklist Completion and Compliance Report: People", report, PERSON_COLUMNS, report.people as unknown as Record<string, unknown>[])
    }
    if (groupBy === "department" || groupBy === "both") {
        addSheet(workbook, "Departments", "Checklist Completion and Compliance Report: Departments", report, DEPARTMENT_COLUMNS, report.departments as unknown as Record<string, unknown>[])
    }
    await workbook.xlsx.write(res)
    res.end()
}
