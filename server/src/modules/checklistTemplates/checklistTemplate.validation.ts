import { z } from "zod"
import { CHECKLIST_TEMPLATE_TARGETS } from "../../db/schema/ticket.js"

const templateItemShape = z.object({
    label: z.string().trim().min(1).max(191),
    order: z.number().int().min(0).optional(),
    requiredImageCount: z.number().int().min(0).optional(),
    maxImageCount: z.number().int().min(0).optional(),
    requiresLivePhoto: z.boolean().optional(),
    defaultAssigneeId: z.string().min(1).optional(),
})

const savedItemShape = z.object({
    id: z.string().min(1).optional(),
    label: z.string().trim().min(1).max(191),
    requiredImageCount: z.number().int().min(0),
    maxImageCount: z.number().int().min(0).nullable(),
    requiresLivePhoto: z.boolean(),
    defaultAssigneeId: z.string().min(1).nullable(),
})

export const createChecklistTemplateSchema = z.object({
    name: z.string().trim().min(1).max(191),
    appliesTo: z.enum(CHECKLIST_TEMPLATE_TARGETS),
    departmentId: z.string().min(1).optional(),
    items: z.array(templateItemShape).optional(),
})

export const updateChecklistTemplateSchema = z.object({
    name: z.string().trim().min(1).max(191).optional(),
    departmentId: z.string().min(1).nullable().optional(),
    /** Every step to keep or add, in order. A step with an id is changed; one without is new. */
    items: z.array(savedItemShape).max(200).optional(),
    /** Steps to delete. Left alone when missing from both lists, so a step someone else just added is never lost. */
    removedItemIds: z.array(z.string().min(1)).max(200).optional(),
})

export const createChecklistTemplateItemSchema = templateItemShape

export const updateChecklistTemplateItemSchema = z.object({
    label: z.string().trim().min(1).max(191).optional(),
    order: z.number().int().min(0).optional(),
    requiredImageCount: z.number().int().min(0).optional(),
    maxImageCount: z.number().int().min(0).nullable().optional(),
    requiresLivePhoto: z.boolean().optional(),
    defaultAssigneeId: z.string().min(1).nullable().optional(),
})

export type CreateChecklistTemplateInput = z.infer<typeof createChecklistTemplateSchema>
export type UpdateChecklistTemplateInput = z.infer<typeof updateChecklistTemplateSchema>
export type CreateChecklistTemplateItemInput = z.infer<typeof createChecklistTemplateItemSchema>
export type UpdateChecklistTemplateItemInput = z.infer<typeof updateChecklistTemplateItemSchema>