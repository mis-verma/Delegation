import { z } from "zod"
import { CHECKLIST_RECURRENCES, CHECKLIST_RESPONSE_MODES, MAX_EARLY_LATE_DAYS } from "../../db/schema/checklistDefinition.js"
import { ANSWER_MODES, CHOICE_ANSWER_MODES } from "./checklistCreateAnswer.js"
import { auditFields } from "./checklistDefinition.validation.js"

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Expected HH:mm")
const dedupedIdArray = z.array(z.string().min(1)).max(500, "Too many ids").transform((ids) => [...new Set(ids)])

export const checklistCreateImportPublishSchema = z.object({
    groups: z.array(z.object({
        name: z.string().trim().min(1, "Every checklist needs a name").max(191, "Keep the name under 192 characters"),
        recurrence: z.enum(CHECKLIST_RECURRENCES),
        storeIds: dedupedIdArray.pipe(z.array(z.string()).min(1, "Pick at least one store")),
        assigneeIds: dedupedIdArray,
        items: z.array(z.object({
            label: z.string().trim().min(1).max(191),
            answer: z.enum(ANSWER_MODES),
            options: z.array(z.string().trim().min(1).max(191)).max(50, "At most 50 options").optional(),
            audit: z.object(auditFields).optional(),
        }).refine((item) => !CHOICE_ANSWER_MODES.has(item.answer) || new Set(item.options ?? []).size >= 2, {
            message: "A multiple choice or dropdown question needs at least two options",
            path: ["options"],
        }).refine((item) => item.answer !== "AUDIT" || !!item.audit?.auditUserIds?.length, {
            message: "Pick at least one person to check",
            path: ["audit"],
        })).min(1, "Needs at least one question").max(200, "A checklist can have at most 200 items"),
        opensTime: timeOfDay.optional(),
        cutoffTime: timeOfDay.optional(),
        lateUntilTime: timeOfDay.optional(),
        dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD").optional(),
        earlyDays: z.number().int().min(0).max(MAX_EARLY_LATE_DAYS).optional(),
        lateDays: z.number().int().min(0).max(MAX_EARLY_LATE_DAYS).optional(),
        staysOpen: z.boolean().optional(),
        isAudit: z.boolean().optional(),
    })).min(1, "Nothing to create").max(100, "At most 100 checklists in one batch"),
    startDate: z.string().optional(),
    opensTime: timeOfDay.optional(),
    cutoffTime: timeOfDay.optional(),
    lateUntilTime: timeOfDay.optional(),
    responseMode: z.enum(CHECKLIST_RESPONSE_MODES).optional(),
})

export type ChecklistCreateImportPublishInput = z.infer<typeof checklistCreateImportPublishSchema>
