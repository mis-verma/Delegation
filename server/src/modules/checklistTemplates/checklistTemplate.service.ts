import { createId } from "@paralleldrive/cuid2"
import { db } from "../../config/db.js"
import { checklistTemplates, checklistTemplateItems } from "../../db/schema/index.js"
import { eq, and, asc, inArray, isNull } from "drizzle-orm"
import { AppError } from "../../utils/AppError.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import type {
    CreateChecklistTemplateInput,
    UpdateChecklistTemplateInput,
    CreateChecklistTemplateItemInput,
    UpdateChecklistTemplateItemInput,
} from "./checklistTemplate.validation.js"
import { auditService } from "../audit/audit.service.js"

const NOT_DELETED = isNull(checklistTemplates.deletedAt)

const getTemplateWithItems = async (id: string) => {
    const [template] = await db.select().from(checklistTemplates).where(and(eq(checklistTemplates.id, id), NOT_DELETED)).limit(1)
    if (!template) return undefined
    const items = await db.select().from(checklistTemplateItems).where(eq(checklistTemplateItems.templateId, id)).orderBy(asc(checklistTemplateItems.order))
    return { ...template, items }
}

export const checklistTemplateService = {
    async list(appliesTo?: "TASK" | "TICKET") {
        const templateRows = await db
            .select()
            .from(checklistTemplates)
            .where(appliesTo ? and(NOT_DELETED, eq(checklistTemplates.appliesTo, appliesTo)) : NOT_DELETED)
            .orderBy(asc(checklistTemplates.name))
        const templateIds = templateRows.map((t) => t.id)
        const itemRows = templateIds.length
            ? await db.select().from(checklistTemplateItems).where(inArray(checklistTemplateItems.templateId, templateIds)).orderBy(asc(checklistTemplateItems.order))
            : []
        const itemsByTemplate = new Map<string, typeof itemRows>()
        for (const item of itemRows) {
            const list = itemsByTemplate.get(item.templateId) ?? []
            list.push(item)
            itemsByTemplate.set(item.templateId, list)
        }
        return templateRows.map((t) => ({ ...t, items: itemsByTemplate.get(t.id) ?? [] }))
    },

    async getById(id: string) {
        const template = await getTemplateWithItems(id)
        if (!template) throw AppError.notFound("Checklist template not found")
        return template
    },

    async create(input: CreateChecklistTemplateInput, user: AccessTokenPayload) {
        const id = createId()
        await db.insert(checklistTemplates).values({
            id,
            name: input.name,
            appliesTo: input.appliesTo,
            departmentId: input.departmentId ?? null,
            createdBy: user.sub,
        })

        if (input.items?.length) {
            await db.insert(checklistTemplateItems).values(
                input.items.map((item, index) => ({
                    id: createId(),
                    label: item.label,
                    order: item.order ?? index,
                    requiredImageCount: item.requiredImageCount ?? 0,
                    maxImageCount: item.maxImageCount ?? null,
                    requiresLivePhoto: item.requiresLivePhoto ?? false,
                    defaultAssigneeId: item.defaultAssigneeId ?? null,
                    templateId: id,
                })),
            )
        }

        const created = await getTemplateWithItems(id)
        await auditService.record({ entityType: "ChecklistTemplate", entityId: id, action: "CREATE", actorId: user.sub, after: created })
        return created
    },

    async update(id: string, input: UpdateChecklistTemplateInput, user: AccessTokenPayload) {
        const { items, removedItemIds = [], ...fields } = input
        if (removedItemIds.length && user.role !== "ADMIN") throw AppError.forbidden("Only an admin can delete a step.")
        const before = await getTemplateWithItems(id)
        if (!before) throw AppError.notFound("Checklist template not found")

        const known = new Set(before.items.map((item) => item.id))
        if (items?.some((item) => item.id && !known.has(item.id))) throw AppError.conflict("A step was deleted while you were editing. Open the template again.")

        const updatedAt = new Date()
        await db.transaction(async (tx) => {
            await tx.update(checklistTemplates).set({ ...fields, updatedAt }).where(eq(checklistTemplates.id, id))
            if (removedItemIds.length) {
                await tx.delete(checklistTemplateItems).where(and(eq(checklistTemplateItems.templateId, id), inArray(checklistTemplateItems.id, removedItemIds)))
            }
            for (const [order, { id: itemId, ...step }] of (items ?? []).entries()) {
                if (itemId) await tx.update(checklistTemplateItems).set({ ...step, order, updatedAt }).where(eq(checklistTemplateItems.id, itemId))
                else await tx.insert(checklistTemplateItems).values({ id: createId(), templateId: id, order, ...step })
            }
        })

        const after = await getTemplateWithItems(id)
        await auditService.record({ entityType: "ChecklistTemplate", entityId: id, action: "UPDATE", actorId: user.sub, before, after })
        return after
    },

    async remove(id: string, actorId: string) {
        const [template] = await db.select().from(checklistTemplates).where(and(eq(checklistTemplates.id, id), NOT_DELETED)).limit(1)
        if (!template) throw AppError.notFound("Checklist template not found")
        const deletedAt = new Date()
        await db.update(checklistTemplates).set({ deletedAt, updatedAt: deletedAt }).where(eq(checklistTemplates.id, id))
        await auditService.record({ entityType: "ChecklistTemplate", entityId: id, action: "DELETE", actorId, before: template })
        return template
    },

    async addItem(templateId: string, input: CreateChecklistTemplateItemInput) {
        const [template] = await db.select({ id: checklistTemplates.id }).from(checklistTemplates).where(and(eq(checklistTemplates.id, templateId), NOT_DELETED)).limit(1)
        if (!template) throw AppError.notFound("Checklist template not found")
        const id = createId()
        await db.insert(checklistTemplateItems).values({
            id,
            label: input.label,
            order: input.order ?? 0,
            requiredImageCount: input.requiredImageCount ?? 0,
            maxImageCount: input.maxImageCount ?? null,
            requiresLivePhoto: input.requiresLivePhoto ?? false,
            defaultAssigneeId: input.defaultAssigneeId ?? null,
            templateId,
        })
        const [item] = await db.select().from(checklistTemplateItems).where(eq(checklistTemplateItems.id, id)).limit(1)
        return item
    },

    async updateItem(itemId: string, input: UpdateChecklistTemplateItemInput) {
        const [existing] = await db.select({ id: checklistTemplateItems.id }).from(checklistTemplateItems).where(eq(checklistTemplateItems.id, itemId)).limit(1)
        if (!existing) throw AppError.notFound("Checklist template item not found")

        const patch: Partial<typeof checklistTemplateItems.$inferInsert> = { updatedAt: new Date() }
        if (input.label !== undefined) patch.label = input.label
        if (input.order !== undefined) patch.order = input.order
        if (input.requiredImageCount !== undefined) patch.requiredImageCount = input.requiredImageCount
        if (input.maxImageCount !== undefined) patch.maxImageCount = input.maxImageCount
        if (input.requiresLivePhoto !== undefined) patch.requiresLivePhoto = input.requiresLivePhoto
        if (input.defaultAssigneeId !== undefined) patch.defaultAssigneeId = input.defaultAssigneeId

        await db.update(checklistTemplateItems).set(patch).where(eq(checklistTemplateItems.id, itemId))
        const [item] = await db.select().from(checklistTemplateItems).where(eq(checklistTemplateItems.id, itemId)).limit(1)
        return item
    },

    async removeItem(itemId: string) {
        const [item] = await db.select().from(checklistTemplateItems).where(eq(checklistTemplateItems.id, itemId)).limit(1)
        if (!item) throw AppError.notFound("Checklist template item not found")
        await db.delete(checklistTemplateItems).where(eq(checklistTemplateItems.id, itemId))
        return item
    },
}
