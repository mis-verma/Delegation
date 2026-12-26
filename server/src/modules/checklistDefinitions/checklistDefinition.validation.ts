import { MAX_EVENT_DAYS, MAX_EXHIBITIONS, countEventRunDays, eventSpanDays, exhibitionRosterProblem, dayKeyMs, type ExhibitionRange } from "../scores/workingDayRules.js"
import { z } from "zod"
import { lateWindowProblem, sameOpenAndCloseProblem, type LateWindowInput } from "./lateWindow.js"
import {
    CHECKLIST_RECURRENCES,
    CHECKLIST_SCORING_MODES, CHECKLIST_EXHIBITION_RESETS, MAX_EARLY_LATE_DAYS,
    CHECKLIST_ASSIGNEE_ROLES,
    CHECKLIST_RESPONSE_MODES,
    CHECKLIST_ICONS,
    CHECKLIST_ITEM_TYPES,
    CHECKLIST_CONDITIONAL_ACTIONS,
    YES_NO_VALUES,
} from "../../db/schema/checklistDefinition.js"

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Expected HH:mm")

const dedupedIdArray = z.array(z.string().min(1)).max(500, "Too many ids").transform((ids) => [...new Set(ids)])

const uniqueIdArray = (message: string) => dedupedIdArray.pipe(z.array(z.string()).min(1, message))

const accessoryName = z.string().max(191, "Keep each item under 192 characters").transform((v) => v.trim())
const accessoryList = z.array(accessoryName).transform((names) => [...new Set(names.filter((n) => n !== ""))])
const accessoriesByTypeSchema = z
    .record(
        z.string().min(1).max(191),
        z.array(accessoryName).max(40, "At most 40 items per dress type").pipe(accessoryList),
    )
    .refine((m) => Object.keys(m).length <= 12, "At most 12 dress types per question")
    .transform((m) => {
        const kept = Object.entries(m).filter(([, names]) => names.length > 0)
        return kept.length ? Object.fromEntries(kept) : null
    })

const BOOLEAN_TYPES = new Set(["YES_NO", "PASS_FAIL"])

type AccessoryLists = {
    itemType?: string | null
    accessories?: string[] | null
    accessoriesFemale?: string[] | null
    accessoriesMale?: string[] | null
    accessoriesByType?: Record<string, string[]> | null
    criticalAccessories?: string[] | null
    accessoryPoints?: Record<string, number> | null
}

/** In an audit, Yes (or Pass) earns the mark unless the question names another good answer. */
export const goodAnswersFor = (item: { itemType?: string | null; acceptableAnswers?: string[] | null }, isAudit: boolean): string[] | null => {
    if (item.acceptableAnswers?.length) return item.acceptableAnswers
    return isAudit && BOOLEAN_TYPES.has(item.itemType ?? "") ? ["YES"] : null
}

export const criticalAccessoriesFor = (item: AccessoryLists): string[] | null => {
    if (item.itemType !== "AUDIT" || !item.criticalAccessories?.length) return null
    const listed = new Set([
        ...(item.accessories ?? []),
        ...(item.accessoriesFemale ?? []),
        ...(item.accessoriesMale ?? []),
        ...Object.values(item.accessoriesByType ?? {}).flat(),
    ])
    const kept = item.criticalAccessories.filter((name) => listed.has(name))
    return kept.length ? kept : null
}

export const accessoryPointsFor = (item: AccessoryLists): Record<string, number> | null => {
    if (item.itemType !== "AUDIT" || !item.accessoryPoints) return null
    const listed = new Set([
        ...(item.accessories ?? []),
        ...(item.accessoriesFemale ?? []),
        ...(item.accessoriesMale ?? []),
        ...Object.values(item.accessoriesByType ?? {}).flat(),
    ])
    const kept = Object.entries(item.accessoryPoints).filter(([name, points]) => listed.has(name) && points !== 1)
    return kept.length ? Object.fromEntries(kept) : null
}

const CHOICE_RULE_TYPES: string[] = ["YES_NO", "PASS_FAIL", "MULTIPLE_CHOICE", "DROPDOWN"]
const RANGE_RULE_TYPES: string[] = ["NUMBER_ENTRY", "RATING"]

const REFERENCE_IMAGE_PATH = /^\/uploads\/checklist-references\/[a-f0-9]{32}\.(jpg|png|webp|gif)$/i

const referenceImageUrl = z.string().max(2048).nullable().optional()
    .transform((v) => (v ? v.split("?")[0]! : v))
    .refine((v) => !v || REFERENCE_IMAGE_PATH.test(v), { message: "That example photo was not uploaded here." })

const dayKeyShape = z.string().refine((v) => dayKeyMs(v) !== null, "Pick a real date")
const placeShape = (max: number) => z.string().trim().max(max, `Keep it to ${max} characters or fewer`).optional().transform((v) => v || undefined)

const exhibitionRangeShape = z.object({
    start: dayKeyShape,
    end: dayKeyShape,
    location: placeShape(80),
    venue: placeShape(120),
    venueClass: placeShape(10),
})

export const applyExhibitionRosterSchema = z.object({
    storeIds: z.array(z.string().min(1).max(191)).min(1).max(50),
    excludeId: z.string().min(1).max(191).optional(),
    /** Only these checklists change. Without it, every daily checklist on the stores does. */
    definitionIds: z.array(z.string().min(1).max(191)).min(1, "Pick at least one checklist").max(500).optional(),
    exhibitionRanges: z.array(exhibitionRangeShape).min(1, "Add at least one exhibition").max(MAX_EXHIBITIONS, `A roster can hold at most ${MAX_EXHIBITIONS} exhibitions`),
}).superRefine((value, ctx) => {
    const problem = exhibitionRosterProblem(value.exhibitionRanges)
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["exhibitionRanges"], message: problem })
})

/** What one checklist can hand to others. Questions, people and stores always stay each checklist's own. */
export const SHARED_SETTINGS = ["times", "activeWeekdays", "dayWindow", "critical", "includeOnLeave", "responseMode", "scoringMode", "reviewers"] as const
export type SharedSetting = (typeof SHARED_SETTINGS)[number]

export const shareSettingsSchema = z.object({
    settings: z.array(z.enum(SHARED_SETTINGS)).min(1),
    definitionIds: z.array(z.string().min(1).max(191)).min(1).max(500),
})

export const startNextExhibitionSchema = z.object({
    end: dayKeyShape,
    location: placeShape(80),
    venue: placeShape(120),
    venueClass: placeShape(10),
})

export const exhibitionRosterQuerySchema = z.object({
    storeIds: z.string().max(2000).transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),
    excludeId: z.string().max(191).optional(),
})

/** What an Audit question holds besides its text. The bulk upload sends the same fields. */
export const auditFields = {
    auditUserIds: dedupedIdArray.optional(),
    accessories: accessoryList.nullable().optional().transform((v) => v ?? undefined),
    accessoriesFemale: accessoryList.nullable().optional().transform((v) => v ?? undefined),
    accessoriesMale: accessoryList.nullable().optional().transform((v) => v ?? undefined),
    accessoriesByType: accessoriesByTypeSchema.nullable().optional().transform((v) => v ?? undefined),
    criticalAccessories: z.array(accessoryName).max(200).pipe(accessoryList).nullable().optional().transform((v) => v ?? undefined),
    accessoryPoints: z.record(z.string().trim().min(1).max(191), z.number().int().min(1, "Points start at 1").max(100, "Keep points at 100 or less"))
        .refine((m) => Object.keys(m).length <= 200, "Too many items")
        .nullable().optional().transform((v) => v ?? undefined),
    auditPhotoOnlyOnMiss: z.boolean().optional(),
}

const definitionItemShape = z.object({
    id: z.string().min(1).max(191).optional(),
    label: z.string().trim().min(1).max(20000),
    order: z.number().int().min(0).optional(),
    floor: z.string().trim().max(120).nullable().optional().transform((v) => (v === '' ? null : v)),
    section: z.string().trim().max(120).nullable().optional().transform((v) => (v === '' ? null : v)),
    sectionOwnerId: z.string().trim().max(191).nullable().optional().transform((v: string | null | undefined) => (v === '' ? null : v)),
    requiredImageCount: z.number().int().min(0).optional(),
    maxImageCount: z.number().int().min(0).nullable().optional(),
    requiresLivePhoto: z.boolean().optional(),
    referenceImageUrl,
    isCritical: z.boolean().optional(),
    allowNotApplicable: z.boolean().optional(),
    itemType: z.enum(CHECKLIST_ITEM_TYPES).optional(),
    ...auditFields,
    numberEntryUnit: z.string().trim().min(1).max(191).nullable().optional(),
    numberEntryMin: z.number().nullable().optional(),
    numberEntryMax: z.number().nullable().optional(),
    ratingScale: z.number().int().min(2).max(10).nullable().optional(),
    options: z.array(z.string().min(1)).optional(),
    gpsTargetLat: z.number().min(-90).max(90).nullable().optional(),
    gpsTargetLng: z.number().min(-180).max(180).nullable().optional(),
    gpsRadiusMeters: z.number().min(1).nullable().optional(),
    signatureLabels: z.array(z.string().min(1)).optional(),
    qrExpectedValue: z.string().trim().min(1).max(191).nullable().optional(),
    cashExpectedAmount: z.number().min(0).nullable().optional(),
    acceptableAnswers: z.array(z.string().min(1)).nullable().optional(),
    acceptableMin: z.number().nullable().optional(),
    acceptableMax: z.number().nullable().optional(),
    yesActions: z.array(z.enum(CHECKLIST_CONDITIONAL_ACTIONS)).optional(),
    noActions: z.array(z.enum(CHECKLIST_CONDITIONAL_ACTIONS)).optional(),
}).transform((item) => {
    const type = item.itemType ?? ""
    return {
        ...item,
        acceptableAnswers: CHOICE_RULE_TYPES.includes(type) ? item.acceptableAnswers : null,
        acceptableMin: RANGE_RULE_TYPES.includes(type) ? item.acceptableMin : null,
        acceptableMax: RANGE_RULE_TYPES.includes(type) ? item.acceptableMax : null,
    }
}).refine(item => item.itemType !== "AUDIT" || (item.auditUserIds?.length ?? 0) >= 1, {
    message: "Pick at least one person to audit",
    path: ["auditUserIds"],
}).refine(item => item.maxImageCount == null || (item.requiredImageCount ?? 0) <= item.maxImageCount, {
    message: "Minimum photos can't be more than the maximum",
    path: ["maxImageCount"],
}).refine(item => item.numberEntryMin == null || item.numberEntryMax == null || item.numberEntryMin <= item.numberEntryMax, {
    message: "Minimum must be less than or equal to maximum",
    path: ["numberEntryMax"],
}).refine(item => !["MULTIPLE_CHOICE", "DROPDOWN"].includes(item.itemType ?? "") || (item.options?.length ?? 0) >= 2, {
    message: "At least two options are required",
    path: ["options"],
}).refine(item => item.gpsRadiusMeters == null || (item.gpsTargetLat != null && item.gpsTargetLng != null), {
    message: "A target location is required when a radius is set",
    path: ["gpsRadiusMeters"],
}).refine(item => item.itemType !== "VIDEO_UPLOAD" || (item.requiredImageCount ?? 0) >= 1, {
    message : "At least one video is required for a video upload item",
    path : ["requiredImageCount"],
}).refine(item => (!item.yesActions?.length && !item.noActions?.length) || ["YES_NO", "PASS_FAIL"].includes(item.itemType ?? ""), {
    message: "Conditional rules only apply to Yes/No or Pass/Fail items",
    path: ["yesActions"],
}).superRefine((item, ctx) => {
    const type = item.itemType ?? ""
    const answers = item.acceptableAnswers ?? []
    const { acceptableMin: min, acceptableMax: max } = item

    if (type === "YES_NO" || type === "PASS_FAIL") {
        if (answers.some((a) => !(YES_NO_VALUES as readonly string[]).includes(a))) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["acceptableAnswers"], message: "The good answer must be Yes or No" })
        }
    } else if (type === "MULTIPLE_CHOICE" || type === "DROPDOWN") {
        const options = item.options ?? []
        const bad = answers.filter((a) => !options.includes(a))
        if (bad.length) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["acceptableAnswers"],
                message: `Good answer ${bad.map((b) => `"${b}"`).join(", ")} is not one of the options`,
            })
        }
    }

    if (!RANGE_RULE_TYPES.includes(type)) return
    if (min != null && max != null && min > max) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["acceptableMax"], message: "Good answer minimum can't be more than the maximum" })
        return
    }
    const outside = (lo: number, hi: number) => (min != null && (min < lo || min > hi)) || (max != null && (max < lo || max > hi))
    if (type === "RATING" && item.ratingScale != null && outside(1, item.ratingScale)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["acceptableMax"], message: `Good answer range must be between 1 and ${item.ratingScale}` })
    }
    if (type === "NUMBER_ENTRY" && item.numberEntryMin != null && item.numberEntryMax != null && outside(item.numberEntryMin, item.numberEntryMax)) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["acceptableMax"],
            message: `Good answer range must be between ${item.numberEntryMin} and ${item.numberEntryMax}`,
        })
    }
})

const dayCount = (label: string) =>
    z.number().int(`${label} must be a whole number of days`).min(0, `${label} can't be negative`).max(MAX_EARLY_LATE_DAYS, `${label} can be at most ${MAX_EARLY_LATE_DAYS} days`)

const checklistDefinitionFields = {
    name: z.string().trim().min(1, "Give the checklist a name").max(191, "Keep the name under 192 characters"),
    description: z.string().max(16000, "Keep the description under 16,000 characters").optional(),
    storeIds: uniqueIdArray("At least one store is required"),
    recurrence: z.enum(CHECKLIST_RECURRENCES),
    scoringMode: z.enum(CHECKLIST_SCORING_MODES).optional(),
    startDate: z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), "Start date isn't a valid date"),
    opensTime: timeOfDay.optional(),
    cutoffTime: timeOfDay.optional(),
    lateUntilTime: timeOfDay.optional(),
    assigneeIds: dedupedIdArray,
    reviewerIds: dedupedIdArray.optional(),
    assigneeRoles: z.array(z.enum(CHECKLIST_ASSIGNEE_ROLES)).optional(),
    icon: z.enum(CHECKLIST_ICONS).optional(),
    responseMode: z.enum(CHECKLIST_RESPONSE_MODES).optional(),
    occurrenceDays: z.array(z.number().int().min(0).max(31)).max(2).nullable().optional(),
    activeWeekdays: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one working day").max(7)
        .transform((d) => [...new Set(d)].sort()).nullable().optional(),
    endDate: z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), "Last day isn't a valid date").nullable().optional(),
    includeOnLeave: z.boolean().optional(),
    exhibitionReset: z.enum(CHECKLIST_EXHIBITION_RESETS).optional(),
    earlyDays: dayCount("Shows early").optional(),
    lateDays: dayCount("Can finish late").optional(),
    staysOpen: z.boolean().optional(),
    isCritical: z.boolean().optional(),
    headGraceDays: dayCount("Head's extra days").optional(),
    exhibitionRanges: z.array(exhibitionRangeShape).min(1, "Add at least one exhibition or clear the roster").max(MAX_EXHIBITIONS, `A roster can hold at most ${MAX_EXHIBITIONS} exhibitions`).nullable().optional(),
    items: z.array(definitionItemShape).min(1, "At least one checklist item is required").max(200, "A checklist can have at most 200 items"),
}

const refineLateWindow = (value: LateWindowInput, ctx: z.RefinementCtx) => {
    const problem = lateWindowProblem(value)
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["lateUntilTime"], message: problem })
    const sameTime = sameOpenAndCloseProblem(value)
    if (sameTime) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["cutoffTime"], message: sameTime })
}

const PICKED_RANGE: Partial<Record<(typeof CHECKLIST_RECURRENCES)[number], { counts: readonly number[]; min: number; max: number; message: string }>> = {
    TWICE_WEEKLY: { counts: [2], min: 0, max: 6, message: "Pick two different days of the week" },
    TWICE_MONTHLY: { counts: [2], min: 1, max: 31, message: "Pick two different dates of the month" },
    MONTHLY: { counts: [0, 1], min: 1, max: 31, message: "Pick one date of the month, or leave it due on the last day" },
}

const refineOccurrence = (value: { recurrence: (typeof CHECKLIST_RECURRENCES)[number]; occurrenceDays?: number[] | null }, ctx: z.RefinementCtx) => {
    const range = PICKED_RANGE[value.recurrence]
    if (!range) return
    const days = value.occurrenceDays ?? []
    const valid = range.counts.includes(days.length) && new Set(days).size === days.length && days.every((d) => d >= range.min && d <= range.max)
    if (!valid) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["occurrenceDays"], message: range.message })
}

const refineRoster = (value: { recurrence: (typeof CHECKLIST_RECURRENCES)[number]; exhibitionRanges?: ExhibitionRange[] | null; activeWeekdays?: number[] | null }, ctx: z.RefinementCtx) => {
    const ranges = value.exhibitionRanges
    if (!ranges?.length) return
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["exhibitionRanges"], message })
    if (value.recurrence !== "DAILY") return fail("Only a daily checklist can have an exhibition roster")
    const problem = exhibitionRosterProblem(ranges)
    if (problem) return fail(problem)
    const weekdays = value.activeWeekdays ?? null
    if (weekdays && ranges.every((r) => countEventRunDays(new Date(r.start), new Date(r.end), weekdays) === 0)) fail("None of the picked weekdays fall inside the exhibitions")
}

const refineEndDate = (value: { recurrence: (typeof CHECKLIST_RECURRENCES)[number]; startDate: string; endDate?: string | null; activeWeekdays?: number[] | null; exhibitionRanges?: ExhibitionRange[] | null }, ctx: z.RefinementCtx) => {
    if (!value.endDate || value.exhibitionRanges?.length) return
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message })
    if (value.recurrence !== "DAILY") return fail("Only a daily checklist can have a last day")
    const start = new Date(value.startDate)
    const end = new Date(value.endDate)
    const span = eventSpanDays(start, end)
    if (span === 0) return fail("The last day can't be before the start date")
    if (span > MAX_EVENT_DAYS) return fail(`An exhibition can run at most ${MAX_EVENT_DAYS} days. Pick an earlier last day`)
    if (value.activeWeekdays && countEventRunDays(start, end, value.activeWeekdays) === 0) fail("None of the picked weekdays fall between the start date and the last day")
}

export const createChecklistDefinitionSchema = z.object(checklistDefinitionFields).superRefine(refineLateWindow).superRefine(refineOccurrence).superRefine(refineEndDate).superRefine(refineRoster)

export const updateChecklistDefinitionSchema = z.object({
    ...checklistDefinitionFields,
    version: z.number().int().min(1),
}).superRefine(refineLateWindow).superRefine(refineOccurrence).superRefine(refineEndDate).superRefine(refineRoster)

export const setChecklistDefinitionActiveSchema = z.object({
    isActive: z.boolean(),
})

export const DEFINITION_SORTS = ["name", "name-desc", "newest", "oldest"] as const
export type DefinitionSort = (typeof DEFINITION_SORTS)[number]

export const listChecklistDefinitionsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    sort: z.enum(DEFINITION_SORTS).optional(),
})

export type CreateChecklistDefinitionInput = z.infer<typeof createChecklistDefinitionSchema>
export type UpdateChecklistDefinitionInput = z.infer<typeof updateChecklistDefinitionSchema>
export type SetChecklistDefinitionActiveInput = z.infer<typeof setChecklistDefinitionActiveSchema>
export type ApplyExhibitionRosterInput = z.infer<typeof applyExhibitionRosterSchema>
export type ShareSettingsInput = z.infer<typeof shareSettingsSchema>
export type StartNextExhibitionInput = z.infer<typeof startNextExhibitionSchema>
