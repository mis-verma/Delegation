import { z } from "zod"
import { objectId } from "../../utils/index.js"
import { MAX_DEPARTMENT_NAME } from "../../utils/departmentName.js"

export const createDepartmentSchema = z.object({
    /** The department's own name, without its store. */
    name: z.string().trim().min(1, "Name is required").max(MAX_DEPARTMENT_NAME, `Keep the name under ${MAX_DEPARTMENT_NAME} letters`),
    isActive: z.boolean().optional(),
    storeId: objectId.optional(),
    headOptional: z.boolean().optional(),
    alarmReminders: z.boolean().optional(),
    checklistNaAllowed: z.boolean().optional(),
    checklistGalleryAllowed: z.boolean().optional(),
    weekOffDays: z.array(z.number().int().min(0).max(6)).max(6, "Leave at least one working day").optional(),
})

export const updateDepartmentSchema = createDepartmentSchema.omit({ storeId: true }).partial().extend({
    storeId: objectId.nullable().optional(),
})

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>

export const listDepartmentsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})
