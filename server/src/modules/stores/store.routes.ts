import { z } from "zod"
import { normalizeWeekOff, refreshAfterOrgWeekOffChange, sameWeekOff } from "../users/orgWeekOff.js"
import { and, eq, isNull, ne, sql } from "drizzle-orm"
import { createLookupRouter, describeBlockers } from "../../utils/lookupModule.js";
import { AppError } from "../../utils/AppError.js"
import { MAX_STORE_NAME } from "../../utils/departmentName.js"
import { departmentService } from "../departments/department.service.js"
import { emitOrgChanged } from "../../sockets/socket.js"
import { db } from "../../config/db.js"
import {
    stores,
    users,
    departments,
    tickets,
    checklistDefinitions,
    checklistDefinitionStores,
    checklistInstances,
} from "../../db/schema/index.js"

const storeBodySchema = z.object({
    name: z.string().trim().min(1).max(MAX_STORE_NAME, `Keep the name under ${MAX_STORE_NAME} letters`),
    code: z.string().trim().max(191).optional(),
    address: z.string().trim().max(500).optional(),
    isActive: z.boolean().optional(),
    weekOffDays: z.array(z.number().int().min(0).max(6)).max(6, "Leave at least one working day").optional(),
    managerId: z.string().min(1).max(191).nullable().optional(),
})

const checkManager = async ({ managerId }: Record<string, unknown>) => {
    if (typeof managerId !== "string") return
    const [person] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, managerId), eq(users.isActive, true), ne(users.role, "OWNER"))).limit(1)
    if (!person) throw AppError.badRequest("Pick someone who is active as the store manager.")
}

const countOf = async (query: Promise<{ n: number }[]>) => Number((await query)[0]?.n ?? 0)

const storeBlockers = async (store: { id: string; name: string }) => {
    const id = store.id
    const [people, depts, openTickets, definitions, runs] = await Promise.all([
        countOf(db.select({ n: sql<number>`count(*)` }).from(users).where(eq(users.storeId, id))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(departments).where(eq(departments.storeId, id))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(tickets)
            .where(and(eq(tickets.storeId, id), ne(tickets.status, "CLOSED"), isNull(tickets.deletedAt)))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(checklistDefinitionStores)
            .innerJoin(checklistDefinitions, eq(checklistDefinitions.id, checklistDefinitionStores.definitionId))
            .where(and(eq(checklistDefinitionStores.storeId, id), isNull(checklistDefinitions.deletedAt)))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(checklistInstances).where(eq(checklistInstances.storeId, id))),
    ]);
    return describeBlockers(store.name, [
        { count: people, one: "person", many: "people" },
        { count: depts, one: "department", many: "departments" },
        { count: openTickets, one: "open ticket", many: "open tickets" },
        { count: definitions, one: "checklist", many: "checklists" },
        { count: runs, one: "checklist run", many: "checklist runs" },
    ]);
};

export const StoreRouter = createLookupRouter(stores, storeBodySchema, {
    entityType: "Store",
    deleteBlockers: storeBlockers,
    normalize: normalizeWeekOff,
    check: checkManager,
    onChanged: (id) => emitOrgChanged("store", id),
    afterChange: async (before, after) => {
        if (before && before.name !== after.name) await departmentService.renameForStore(after.id, String(after.name))
        if (sameWeekOff(before?.weekOffDays as number[] | null | undefined, after.weekOffDays as number[] | null | undefined)) return
        await refreshAfterOrgWeekOffChange("store", after.id, String(after.name))
    },
})
