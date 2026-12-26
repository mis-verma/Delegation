import { TICKET_PRIORITIES } from "../../db/schema/ticket.js"
import { z } from "zod"
import { CAPTURE_METHODS } from "../../db/schema/task.js"
import { objectId } from "../../utils/index.js"
import { SNOOZE_CHOICES } from "./alarmSnooze.js"

export const setChecklistInstanceItemDoneSchema = z.object({
    isDone: z.boolean(),
    numericValue: z.number().optional(),
    booleanAnswer: z.enum(["YES", "NO"]).optional(),
    textValue: z.string().optional(),
    dateValue: z.string().optional(),
    gpsLat: z.number().min(-90).max(90).optional(),
    gpsLng: z.number().min(-180).max(180).optional(),
    gpsAccuracy: z.number().min(0).optional(),
    signatureValue: z.string().optional(),
    secondSignatureValue: z.string().optional(),
    conditionalReasonValue: z.string().optional(),
    remarks: z.string().trim().max(1000).nullable().optional(),
    notApplicable: z.boolean().optional(),
})

const reportBoundary = z.union([z.string().datetime({ offset: true }), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use an ISO date or datetime")])

const optionalBoundary = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), reportBoundary.optional())

export const checklistInstanceComplianceReportQuerySchema = z.object({
    groupBy: z.enum(["day", "week", "month", "year", "none"]).default("day"),
    storeId: objectId.optional(),
    assigneeId: objectId.optional(),
    from: reportBoundary.optional(),
    to: reportBoundary.optional(),
})

export const checklistInstanceScoreRunsQuerySchema = z.object({
    from: reportBoundary,
    to: reportBoundary,
    storeId: objectId.optional(),
    departmentId: objectId.optional(),
})

export const checklistInstanceByStoreReportQuerySchema = z.object({
    from: reportBoundary.optional(),
    to: reportBoundary.optional(),
})

export const uploadChecklistInstanceImageSchema = z.object({
    captureMethod: z.enum(CAPTURE_METHODS),
    purpose: z.enum(["GENERAL", "CONDITIONAL_YES", "CONDITIONAL_NO"]).default("GENERAL"),
    takenAt: z.union([z.string(), z.array(z.string())]).optional().transform((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v])),
})

export const reviewChecklistInstanceImageSchema = z.object({
    action: z.enum(["REJECT", "ACCEPT"]),
    reason: z.enum(["BLURRY", "TEXT_UNREADABLE", "CROPPED", "OTHER"]).optional(),
}).refine((v) => v.action === "ACCEPT" || !!v.reason, { message: "Say why the photo is rejected.", path: ["reason"] })

export const verifyChecklistInstanceSchema = z.object({
    action: z.enum(["APPROVE", "REJECT"]),
    note: z.string().optional(),
    fixByHours: z.number().int().min(1).max(72).optional(),
    // The reviewer's per-question notes ride along with the decision, so approving with remarks
    // is one request rather than one per question.
    itemRemarks: z.array(z.object({
        itemId: objectId,
        remark: z.string().trim().max(1000),
    })).max(200).optional(),
}).refine(v => v.action === "APPROVE" || !!v.note?.trim(), {
    message: "A note is required when rejecting.",
    path: ["note"],
})

export const MAX_SEND_BACK_ITEMS = 10

export const sendBackChecklistInstanceSchema = z.object({
    itemIds: z.array(z.string().min(1)).min(1, "Pick at least one question.").max(MAX_SEND_BACK_ITEMS, `You can send back up to ${MAX_SEND_BACK_ITEMS} questions at a time.`),
    note: z.string().trim().min(1, "Say what needs fixing.").max(1000),
    fixByHours: z.number().int().min(1).max(72).optional(),
    photoOnlyItemIds: z.array(z.string().min(1)).max(200).optional(),
})

export const revokeChecklistInstanceSchema = z.object({
    itemId: z.string().min(1).optional(),
    note: z.string().trim().max(1000).optional(),
    /** The filler takes it back only to change some answers: every answer stays as it is. */
    keepAnswers: z.boolean().optional(),
})

export const raiseChecklistTicketSchema = z.object({
    note: z.string().trim().min(5, "Say what is wrong and what to fix.").max(2000),
    tatHours: z.number().positive().max(24 * 30),
    priority: z.enum(TICKET_PRIORITIES).optional(),
})

export const snoozeAlarmSchema = z.object({
    choice: z.enum(SNOOZE_CHOICES),
})

export const completeAllChecklistSchema = z.object({
    reason: z.string().trim().min(5, "Say why you're closing the open questions.").max(500),
})

export const waiveChecklistItemSchema = z.object({
    reason: z.string().trim().min(5, "Say why this is being waived.").max(500),
})

export type SetChecklistInstanceItemDoneInput = z.infer<typeof setChecklistInstanceItemDoneSchema>
export type UploadChecklistInstanceImageInput = z.infer<typeof uploadChecklistInstanceImageSchema>
export type VerifyChecklistInstanceInput = z.infer<typeof verifyChecklistInstanceSchema>
export type RaiseChecklistTicketInput = z.infer<typeof raiseChecklistTicketSchema>
export type ChecklistInstanceComplianceReportQuery = z.infer<typeof checklistInstanceComplianceReportQuerySchema>

const RUN_SORTS = ["recent", "due", "title"] as const
export type RunSort = (typeof RUN_SORTS)[number]

export const listChecklistInstancesQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    from: optionalBoundary,
    to: optionalBoundary,
    status: z.enum(["OPEN", "DUE", "COMPLETED", "OVERDUE"]).optional(),
    definitionId: objectId.optional(),
    storeId: objectId.optional(),
    assigneeId: objectId.optional(),
    personId: objectId.optional(),
    sort: z.enum(RUN_SORTS).optional(),
    q: z.string().trim().max(100).optional().transform((s) => s || undefined),
})

export const summaryQuerySchema = z.object({
    from: optionalBoundary,
    to: optionalBoundary,
})

export const listPendingVerificationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
})

const approvalDays = z.coerce.number().int().min(1).max(366).default(30)

export const approvalBoardQuerySchema = z.object({ days: approvalDays })

export const approvalResponsesQuerySchema = z.object({
    storeId: z.string().min(1).max(191),
    days: approvalDays,
    status: z.enum(["pending", "approved", "sent_back"]).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})

export const decisionsQuerySchema = z.object({
    from: reportBoundary.optional(),
    to: reportBoundary.optional(),
    result: z.enum(["approved", "sent_back"]).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
})

const reportDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-09-28").refine((d) => !Number.isNaN(Date.parse(d + "T00:00:00Z")), "That is not a real date")
export const periodReportQuerySchema = z.object({
    from: reportDay,
    to: reportDay,
    storeId: z.string().min(1).optional(),
    departmentId: z.string().min(1).optional(),
    groupBy: z.enum(["scope", "checklist"]).optional(),
    /** "1" keeps the report to daily checklists; otherwise every repeating checklist is in it. */
    daily: z.enum(["0", "1"]).optional().transform((v) => v === "1"),
}).refine((q) => q.from <= q.to, "From must be on or before To")
  .refine((q) => Date.parse(q.to + "T00:00:00Z") - Date.parse(q.from + "T00:00:00Z") <= 366 * 86_400_000, "Pick at most one year")


const dayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-11-30")

const testRunFilter = {
    userIds: z.array(objectId).max(500).optional(),
    definitionIds: z.array(objectId).max(200).optional(),
    storeId: objectId.optional(),
    departmentId: objectId.optional(),
    fromDate: dayString.optional(),
    toDate: dayString.optional(),
}

const daysInOrder = (v: { fromDate?: string; toDate?: string }) => !v.fromDate || !v.toDate || v.fromDate <= v.toDate

export const testRunPreviewSchema = z.object(testRunFilter).refine(daysInOrder, { message: "The start day has to be on or before the end day.", path: ["toDate"] })

export const testRunPeopleSchema = z.object({
    definitionIds: z.string().optional().transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : undefined)).pipe(z.array(objectId).max(200).optional()),
    storeId: objectId.optional(),
    departmentId: objectId.optional(),
    fromDate: dayString.optional(),
    toDate: dayString.optional(),
}).refine(daysInOrder, { message: "The start day has to be on or before the end day.", path: ["toDate"] })

export const testRunDeleteSchema = z.object({
    ...testRunFilter,
    expectedCount: z.number().int().min(0),
    reason: z.string().trim().min(3, "Say why these runs are being deleted.").max(500),
}).refine(daysInOrder, { message: "The start day has to be on or before the end day.", path: ["toDate"] })

export const deleteRunSchema = z.object({
    reason: z.string().trim().min(3, "Say why this run is being deleted.").max(500),
})

export const recycledRunsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    storeId: objectId.optional(),
    departmentId: objectId.optional(),
    assigneeId: objectId.optional(),
    q: z.string().trim().max(100).optional().transform((s) => s || undefined),
})
