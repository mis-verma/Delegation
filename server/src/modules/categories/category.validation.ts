import { z } from "zod"
import { tatHoursSchema } from "../../utils/tatLimits.js"
import { LABEL_ICON_KEYS } from "../tags/labelIcons.js"

export const MAX_BULK_CATEGORIES = 200
const MAX_NEW_SUBCATEGORIES = 100

const categoryFields = z.object({
    name : z.string().trim().min(1).max(191),
    departmentId : z.string().min(1),
    assigneeIds : z.array(z.string()).optional(),
    tatHours : tatHoursSchema.nullable().optional(),
    priority : z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).nullable().optional(),
    icon : z.enum(LABEL_ICON_KEYS).nullable().optional(),
    isActive : z.boolean().optional()
})

export const updateCategorySchema = categoryFields.partial()

export const createSubcategorySchema = z.object({
    name : z.string().trim().min(1).max(191),
    priority : z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).nullable().optional(),
    tatHours : tatHoursSchema.nullable().optional(),
    assigneeId : z.string().min(1).nullable().optional(),
    departmentId : z.string().min(1).nullable().optional(),
    isActive : z.boolean().optional(),
    sortOrder : z.number().int().min(0).max(10000).optional()
})

export const createCategorySchema = categoryFields.extend({
    subcategories : z.array(createSubcategorySchema).max(MAX_NEW_SUBCATEGORIES)
        .refine((subs) => new Set(subs.map((sub) => sub.name.toLowerCase())).size === subs.length, "Two subcategories have the same name.")
        .optional()
})

export const bulkUpdateCategoriesSchema = z.object({
    ids : z.array(z.string().min(1)).min(1).max(MAX_BULK_CATEGORIES).transform((ids) => [...new Set(ids)]),
    change : categoryFields.omit({ name : true, icon : true }).partial().refine((change) => Object.values(change).some((value) => value !== undefined), "Pick something to change.")
})

export const updateSubcategorySchema = createSubcategorySchema.partial()

export type CreateSubcategoryInput = z.infer<typeof createSubcategorySchema>
export type UpdateSubcategoryInput = z.infer<typeof updateSubcategorySchema>

export type CreateCategoryInput = z.infer<typeof createCategorySchema>
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>
export type BulkUpdateCategoriesInput = z.infer<typeof bulkUpdateCategoriesSchema>
