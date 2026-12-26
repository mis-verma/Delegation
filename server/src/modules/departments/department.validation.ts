import { z } from "zod"
import { objectId } from "../../utils/index.js"
import { MAX_DEPARTMENT_NAME } from "../../utils/departmentName.js"

const occupationName = z.string().trim().min(1, "Occupation name is required").max(80, "Keep the occupation under 80 letters")

/** An id keeps the people who have it when the name changes. */
const occupationSchema = z.object({ id: objectId.optional(), name: occupationName })
export type OccupationInput = z.infer<typeof occupationSchema>

export const addOccupationSchema = z.object({ name: occupationName })

export const createDepartmentSchema = z.object({
    /** The department's own name, without its store. */
    name: z.string().trim().min(1, "Name is required").max(MAX_DEPARTMENT_NAME, `Keep the name under ${MAX_DEPARTMENT_NAME} letters`),
    isActive: z.boolean().optional(),
    storeId: objectId.optional(),
    /** The department this one sits inside; its store then comes from there. */
    parentId: objectId.optional(),
    /** The department in any store whose head approves its checklists and whose score it counts in. */
    reportsToId: objectId.optional(),
    headOptional: z.boolean().optional(),
    alarmReminders: z.boolean().optional(),
    checklistNaAllowed: z.boolean().optional(),
    checklistGalleryAllowed: z.boolean().optional(),
    weekOffDays: z.array(z.number().int().min(0).max(6)).max(6, "Leave at least one working day").optional(),
    /** The whole list: what is left out is removed. */
    occupations: z.array(occupationSchema).max(100, "Keep it to 100 occupations")
        .refine((list) => new Set(list.map((o) => o.name.toLowerCase())).size === list.length, "Two occupations have the same name").optional(),
})

export const updateDepartmentSchema = createDepartmentSchema.omit({ storeId: true, parentId: true, reportsToId: true }).partial().extend({
    storeId: objectId.nullable().optional(),
    parentId: objectId.nullable().optional(),
    reportsToId: objectId.nullable().optional(),
})

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>
export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>

export const listDepartmentsQuerySchema = z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
})
