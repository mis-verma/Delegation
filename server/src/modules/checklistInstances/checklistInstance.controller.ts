import type { Request, Response } from "express"
import { checklistInstanceService, type InstanceRecurrence, type InstanceVerificationStatus } from "./checklistInstance.service.js"
import { setChecklistInstanceItemDoneSchema, verifyChecklistInstanceSchema, sendBackChecklistInstanceSchema, revokeChecklistInstanceSchema, waiveChecklistItemSchema, completeAllChecklistSchema, snoozeAlarmSchema, raiseChecklistTicketSchema, checklistInstanceComplianceReportQuerySchema, checklistInstanceByStoreReportQuerySchema, checklistInstanceScoreRunsQuerySchema, listChecklistInstancesQuerySchema, listPendingVerificationQuerySchema, approvalBoardQuerySchema, approvalResponsesQuerySchema, periodReportQuerySchema, decisionsQuerySchema, summaryQuerySchema, testRunPreviewSchema, testRunDeleteSchema, testRunPeopleSchema, testRunChecklistsSchema, missedRunsQuerySchema, deleteRunSchema, recycledRunsQuerySchema } from "./checklistInstance.validation.js"
import { dayRange, deleteRun, deleteTestRuns, peopleForCleanup, previewTestRuns, runChecklistsForCleanup, restoreRun, listRecycledRuns, purgeRun } from "./checklistRunDeletion.js"
import { approvalBoard, approvalResponses } from "./checklistApprovalBoard.js"
import { dayReport, dayReportQuerySchema } from "./checklistDayReport.js"
import { missedRuns } from "./checklistMissedList.js"
import { cancelSnooze, myRingingAlarms, snoozeAlarm } from "./checklistAlarm.js"
import { dueDatesQuerySchema, myDueDates } from "./checklistDueDates.js"
import { upcomingChecklists, upcomingQuerySchema } from "./checklistUpcoming.js"
import { asyncHandler } from "../../utils/asyncHandler.js"
import { resolveChecklistReportScope } from "./checklistReportScope.js"
import { checklistReportService } from "./checklistReport.service.js"
import { cachedReport } from "../../utils/reportCache.js"
import { followsReviewedRuns, isAdminOrPc } from "../../utils/roles.js"
import { routeParam } from "../../utils/routeParam.js"
import { resetRunResponses } from "./checklistRunReset.js"
import { parseCadence } from "./checklistCadence.js"
import { auditBoard, auditRuns, auditRunsQuerySchema, auditScopeOf } from "./auditRuns.js"
import { headTeamOf, type InstanceListFilter } from "./checklistInstanceShared.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"

const parseIdsParam = (value: unknown): string[] | undefined => {
    if (typeof value !== "string" || !value) return undefined
    const ids = value.split(",").map((v) => v.trim()).filter(Boolean)
    return ids.length ? ids : undefined
}

/** Outside Admin/PC the team list is a department head's department plus the runs they review; anyone else sees only the runs they review. */
const teamScopeOf = (user: AccessTokenPayload): Pick<InstanceListFilter, "reviewerId" | "teamOf"> => {
    if (isAdminOrPc(user.role)) return {}
    const teamOf = headTeamOf(user)
    return teamOf ? { teamOf } : { reviewerId: user.sub }
}

const wantsOthersOnly = (req: Request) => req.query.excludeOwn === "1" || req.query.excludeOwn === "true"

export const checklistInstanceController = {
    getMine: asyncHandler(async (req: Request, res: Response) => {
        const { page, limit, status, from, to } = listChecklistInstancesQuerySchema.parse(req.query)
        const result = await checklistInstanceService.getMine(req.user!.sub, {
            status,
            storeId: req.query.storeId as string | undefined,
            recurrence: req.query.recurrence as InstanceRecurrence | undefined,
            cadence: parseCadence(req.query.cadence),
            verificationStatus: req.query.verificationStatus as InstanceVerificationStatus | undefined,
            departmentId: req.query.departmentId as string | undefined,
            assigneeIds: parseIdsParam(req.query.assigneeIds),
            includeDeleted: false,
            hideEnded: !(isAdminOrPc(req.user!.role)),
            currentOnly: req.query.current === "1",
            from,
            to,
            page,
            limit,
        })
        res.json({ success: true, ...result })
    }),

    getMyFocus: asyncHandler(async (req: Request, res: Response) => {
        const data = await checklistInstanceService.getMyFocus(req.user!.sub, { hideEnded: !(isAdminOrPc(req.user!.role)) })
        res.json({ success: true, data })
    }),

    list: asyncHandler(async (req: Request, res: Response) => {
        const { page, limit, from, to, status, definitionId, storeId, assigneeId, sort, q } = listChecklistInstancesQuerySchema.parse(req.query)
        const isOrgWide = isAdminOrPc(req.user!.role)
        const includeDeleted = isOrgWide && (req.query.includeDeleted === "1" || req.query.includeDeleted === "true")
        const result = await checklistInstanceService.listAll({
            definitionId,
            storeId,
            status,
            cadence: parseCadence(req.query.cadence),
            withoutAudits: req.query.withoutAudits === "1",
            veryCritical: req.query.veryCritical === "1",
            assigneeId,
            ...teamScopeOf(req.user!),
            excludeUserId: wantsOthersOnly(req) ? req.user!.sub : undefined,
            from,
            to,
            includeDeleted,
            sort,
            q,
            page,
            limit,
        })
        res.json({ success: true, ...result })
    }),

    listPendingVerification: asyncHandler(async (req: Request, res: Response) => {
        const { page, limit } = listPendingVerificationQuerySchema.parse(req.query)
        const result = await checklistInstanceService.listPendingVerification(req.user!, page, limit)
        res.json({ success: true, ...result })
    }),

    approvalBoard: asyncHandler(async (req: Request, res: Response) => {
        const data = await approvalBoard(req.user!, approvalBoardQuerySchema.parse(req.query))
        res.json({ success: true, data })
    }),

    approvalResponses: asyncHandler(async (req: Request, res: Response) => {
        const query = approvalResponsesQuerySchema.parse(req.query)
        res.json({ success: true, ...(await approvalResponses(req.user!, routeParam(req, "definitionId"), query)) })
    }),

    dayReport: asyncHandler(async (req: Request, res: Response) => {
        const data = await dayReport(req.user!, routeParam(req, "definitionId"), dayReportQuerySchema.parse(req.query))
        res.json({ success: true, data })
    }),

    auditRuns: asyncHandler(async (req: Request, res: Response) => {
        const result = await auditRuns(auditScopeOf(req.user!), auditRunsQuerySchema.parse(req.query))
        res.json({ success: true, ...result })
    }),

    auditBoard: asyncHandler(async (req: Request, res: Response) => {
        const data = await auditBoard(auditScopeOf(req.user!), auditRunsQuerySchema.parse(req.query))
        res.json({ success: true, data })
    }),

    auditHistory: asyncHandler(async (req: Request, res: Response) => {
        const { page, limit, from, to, storeId, personId } = listChecklistInstancesQuerySchema.parse(req.query)
        const result = await checklistInstanceService.auditHistory(req.user!, {
            from,
            to,
            storeId,
            personId,
            page,
            limit,
        })
        res.json({ success: true, ...result })
    }),

    decisions: asyncHandler(async (req: Request, res: Response) => {
        const query = decisionsQuerySchema.parse(req.query)
        res.json({ success: true, ...(await checklistInstanceService.decisions(req.user!, query)) })
    }),

    missedRuns: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, ...(await missedRuns(missedRunsQuerySchema.parse(req.query))) })
    }),

    reopenApproval: asyncHandler(async (req: Request, res: Response) => {
        const instance = await checklistInstanceService.reopenApproval(routeParam(req, "id"), req.user!)
        res.json({ success: true, data: instance })
    }),

    formerPeople: asyncHandler(async (_req: Request, res: Response) => {
        res.json({ success: true, data: await checklistInstanceService.formerPeople() })
    }),

    formerPeopleNames: asyncHandler(async (_req: Request, res: Response) => {
        res.json({ success: true, data: await checklistInstanceService.formerPeopleNames() })
    }),

    personRuns: asyncHandler(async (req: Request, res: Response) => {
        const { page, limit } = listChecklistInstancesQuerySchema.parse(req.query)
        const result = await checklistInstanceService.personRuns(routeParam(req, "userId"), { page, limit })
        res.json({ success: true, ...result })
    }),

    myApprovalStatus: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await checklistInstanceService.myApprovalStatus(req.user!) })
    }),

    pendingApprovalPreview: asyncHandler(async (req: Request, res: Response) => {
        const { data, meta } = await checklistInstanceService.pendingApprovalPreview(req.user!)
        res.json({ success: true, data, meta })
    }),

    summary: asyncHandler(async (req: Request, res: Response) => {
        const { definitionId, storeId, assigneeId, mine } = req.query
        const { from, to } = summaryQuerySchema.parse(req.query)
        const scopedToSelf = mine === "1" || mine === "true"
        const isOrgWide = isAdminOrPc(req.user!.role)
        const followsReviewed = followsReviewedRuns(req.user!.role)
        const wantsVisible = req.query.scope === "visible" && !scopedToSelf
        const useDepartment = wantsVisible && followsReviewed
        const data = await checklistInstanceService.summary({
            definitionId: definitionId as string | undefined,
            storeId: storeId as string | undefined,
            assigneeId: isOrgWide ? (assigneeId as string | undefined) : undefined,
            assigneeIds: parseIdsParam(req.query.assigneeIds),
            recurrence: req.query.recurrence as InstanceRecurrence | undefined,
            cadence: parseCadence(req.query.cadence),
            verificationStatus: req.query.verificationStatus as InstanceVerificationStatus | undefined,
            departmentId: isOrgWide ? (req.query.departmentId as string | undefined) : undefined,
            ...(useDepartment ? teamScopeOf(req.user!) : {}),
            excludeUserId: wantsVisible && wantsOthersOnly(req) ? req.user!.sub : undefined,
            from,
            to,
            userId: scopedToSelf || (!isOrgWide && !useDepartment) ? req.user!.sub : undefined,
            hideEnded: scopedToSelf || !isOrgWide,
            includeDeleted: isOrgWide && (req.query.includeDeleted === "1" || req.query.includeDeleted === "true"),
        })
        res.json({ success: true, data })
    }),

    periodReport: asyncHandler(async (req: Request, res: Response) => {
        const { from, to, storeId, departmentId, groupBy, daily } = periodReportQuerySchema.parse(req.query)
        res.json({ success: true, data: await cachedReport("period", req, () => checklistInstanceService.periodReport(req.user!, from, to, storeId, departmentId, groupBy, daily)) })
    }),
    departmentScores: asyncHandler(async (req: Request, res: Response) => {
        const { from, to, storeId } = periodReportQuerySchema.parse(req.query)
        res.json({ success: true, data: await cachedReport("departments", req, () => checklistInstanceService.periodDepartmentScores(req.user!, from, to, storeId)) })
    }),
    getOne: asyncHandler(async (req: Request, res: Response) => {
        const instance = await checklistInstanceService.getById(routeParam(req, "id"), req.user!)
        res.json({ success: true, data: instance })
    }),

    itemPrevious: asyncHandler(async (req: Request, res: Response) => {
        const data = await checklistInstanceService.itemPrevious(routeParam(req, "id"), routeParam(req, "itemId"), req.user!)
        res.json({ success: true, data })
    }),

    itemHistory: asyncHandler(async (req: Request, res: Response) => {
        const data = await checklistInstanceService.itemHistory(routeParam(req, "id"), req.user!)
        res.json({ success: true, data })
    }),

    setItemDone: asyncHandler(async (req: Request, res: Response) => {
        const { isDone, ...values } = setChecklistInstanceItemDoneSchema.parse(req.body)
        const item = await checklistInstanceService.setItemDone(routeParam(req, "id"), isDone, req.user!, values)
        res.json({ success: true, data: item })
    }),

    verify: asyncHandler(async (req: Request, res: Response) => {
        const input = verifyChecklistInstanceSchema.parse(req.body)
        const instance = await checklistInstanceService.verify(routeParam(req, "id"), input, req.user!)
        res.json({ success: true, data: instance })
    }),

    submit: asyncHandler(async (req: Request, res: Response) => {
        const instance = await checklistInstanceService.submit(routeParam(req, "id"), req.user!)
        res.json({ success: true, data: instance })
    }),

    deleteRun: asyncHandler(async (req: Request, res: Response) => {
        const { reason } = deleteRunSchema.parse(req.body ?? {})
        res.json({ success: true, data: await deleteRun(routeParam(req, "id"), reason, req.user!) })
    }),

    restoreRun: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await restoreRun(routeParam(req, "id"), req.user!) })
    }),

    purgeRun: asyncHandler(async (req: Request, res: Response) => {
        const { reason } = deleteRunSchema.parse(req.body ?? {})
        res.json({ success: true, data: await purgeRun(routeParam(req, "id"), reason, req.user!) })
    }),

    listRecycledRuns: asyncHandler(async (req: Request, res: Response) => {
        const query = recycledRunsQuerySchema.parse(req.query)
        res.json({ success: true, ...await listRecycledRuns(query, req.user!) })
    }),

    cleanupChecklists: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await runChecklistsForCleanup(req.user!, testRunChecklistsSchema.parse(req.query).kind) })
    }),

    cleanupPeople: asyncHandler(async (req: Request, res: Response) => {
        const { fromDate, toDate, ...rest } = testRunPeopleSchema.parse(req.query)
        res.json({ success: true, data: await peopleForCleanup({ ...rest, ...dayRange(fromDate, toDate) }, req.user!) })
    }),

    previewTestRuns: asyncHandler(async (req: Request, res: Response) => {
        const { fromDate, toDate, ...rest } = testRunPreviewSchema.parse(req.body ?? {})
        res.json({ success: true, data: await previewTestRuns({ ...rest, ...dayRange(fromDate, toDate) }, req.user!) })
    }),

    deleteTestRuns: asyncHandler(async (req: Request, res: Response) => {
        const { expectedCount, reason, fromDate, toDate, ...rest } = testRunDeleteSchema.parse(req.body ?? {})
        res.json({ success: true, data: await deleteTestRuns({ ...rest, ...dayRange(fromDate, toDate) }, expectedCount, reason, req.user!) })
    }),

    revoke: asyncHandler(async (req: Request, res: Response) => {
        const input = revokeChecklistInstanceSchema.parse(req.body ?? {})
        const instance = await checklistInstanceService.revokeSubmission(routeParam(req, "id"), input, req.user!)
        res.json({ success: true, data: instance })
    }),

    resetResponses: asyncHandler(async (req: Request, res: Response) => {
        const instance = await resetRunResponses(routeParam(req, "id"), req.user!)
        res.json({ success: true, data: instance })
    }),

    waiveItem: asyncHandler(async (req: Request, res: Response) => {
        const input = waiveChecklistItemSchema.parse(req.body)
        const instance = await checklistInstanceService.waiveItem(routeParam(req, "id"), routeParam(req, "itemId"), input, req.user!)
        res.json({ success: true, data: instance })
    }),
    unwaiveItem: asyncHandler(async (req: Request, res: Response) => {
        const instance = await checklistInstanceService.unwaiveItem(routeParam(req, "id"), routeParam(req, "itemId"), req.user!)
        res.json({ success: true, data: instance })
    }),
    myAlarms: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await myRingingAlarms(req.user!) })
    }),
    headCritical: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await checklistInstanceService.headCriticalRuns(req.user!) })
    }),
    myDueDates: asyncHandler(async (req: Request, res: Response) => {
        const { from, to } = dueDatesQuerySchema.parse(req.query)
        res.json({ success: true, data: await myDueDates(req.user!.sub, from, to) })
    }),
    upcoming: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await upcomingChecklists(req.user!, upcomingQuerySchema.parse(req.query)) })
    }),
    snoozeAlarm: asyncHandler(async (req: Request, res: Response) => {
        const { choice } = snoozeAlarmSchema.parse(req.body)
        res.json({ success: true, data: await snoozeAlarm(routeParam(req, "id"), choice, req.user!) })
    }),
    cancelSnooze: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await cancelSnooze(routeParam(req, "id"), req.user!) })
    }),
    completeAll: asyncHandler(async (req: Request, res: Response) => {
        const input = completeAllChecklistSchema.parse(req.body)
        const instance = await checklistInstanceService.completeAll(routeParam(req, "id"), input, req.user!)
        res.json({ success: true, data: instance })
    }),
    raiseTicket: asyncHandler(async (req: Request, res: Response) => {
        const input = raiseChecklistTicketSchema.parse(req.body)
        const instance = await checklistInstanceService.raiseTicket(routeParam(req, "id"), routeParam(req, "itemId"), input, req.user!)
        res.status(201).json({ success: true, data: instance })
    }),
    sendBack: asyncHandler(async (req: Request, res: Response) => {
        const input = sendBackChecklistInstanceSchema.parse(req.body)
        const instance = await checklistInstanceService.sendBack(routeParam(req, "id"), input, req.user!)
        res.json({ success: true, data: instance })
    }),

    complianceReport: asyncHandler(async (req: Request, res: Response) => {
        const query = checklistInstanceComplianceReportQuerySchema.parse(req.query)
        const scope = resolveChecklistReportScope(req.user!, query.storeId)
        const isOrgWide = isAdminOrPc(req.user!.role)
        const includeDeleted = isOrgWide && (req.query.includeDeleted === "1" || req.query.includeDeleted === "true")
        const data = await cachedReport("compliance", req, () => checklistInstanceService.complianceReport(scope, { groupBy: query.groupBy, from: query.from, to: query.to, includeDeleted, assigneeId: query.assigneeId }))
        res.json({ success: true, data })
    }),

    byStoreReport: asyncHandler(async (req: Request, res: Response) => {
        const query = checklistInstanceByStoreReportQuerySchema.parse(req.query)
        const scope = resolveChecklistReportScope(req.user!)
        const data = await cachedReport("by-store", req, () => checklistReportService.byStoreReport(scope, query))
        res.json({ success: true, data })
    }),

    departmentMonthlyReport: asyncHandler(async (req: Request, res: Response) => {
        const query = checklistInstanceByStoreReportQuerySchema.parse(req.query)
        const scope = resolveChecklistReportScope(req.user!)
        const data = await cachedReport("department-monthly", req, () => checklistReportService.departmentMonthlyReport(scope, query))
        res.json({ success: true, data })
    }),

    scoreRunsReport: asyncHandler(async (req: Request, res: Response) => {
        const query = checklistInstanceScoreRunsQuerySchema.parse(req.query)
        const scope = resolveChecklistReportScope(req.user!, query.storeId)
        if (scope && !scope.departmentId && query.departmentId) scope.departmentId = query.departmentId
        const data = await cachedReport("score-runs", req, () => checklistReportService.scoreRunsReport(scope, query))
        res.json({ success: true, data })
    }),

    storeDailyReport: asyncHandler(async (req: Request, res: Response) => {
        const query = checklistInstanceByStoreReportQuerySchema.parse(req.query)
        const scope = resolveChecklistReportScope(req.user!)
        const data = await cachedReport("store-daily", req, () => checklistReportService.storeDailyReport(scope, query))
        res.json({ success: true, data })
    }),
}
