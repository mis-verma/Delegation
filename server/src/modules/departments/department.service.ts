import { db } from "../../config/db.js";
import { departments, stores, users, categories } from "../../db/schema/core.js";
import { tickets, tasks, checklistTemplates } from "../../db/schema/index.js";
import { describeBlockers } from "../../utils/lookupModule.js";
import { eq, ne, and, asc, sql, isNull, isNotNull, inArray } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { AppError } from "../../utils/AppError.js";
import type { CreateDepartmentInput, UpdateDepartmentInput } from "./department.validation.js";
import { auditService } from "../audit/audit.service.js";
import { cached, invalidate, cacheKey } from "../../config/queryCache.js";
import { emitOrgChanged } from "../../sockets/socket.js";
import { fullDepartmentName, shortDepartmentName } from "../../utils/departmentName.js";
import { normalizeWeekOff, refreshAfterOrgWeekOffChange, sameWeekOff } from "../users/orgWeekOff.js";

const CACHE_PREFIX = "lookup:Department";
const CACHE_TTL_SECONDS = 300;
const dropCache = () => invalidate(CACHE_PREFIX);

const getByIdOrThrow = async (id: string) => {
    const [department] = await db.select().from(departments).where(eq(departments.id, id)).limit(1);
    if (!department) throw AppError.notFound("Department not found");
    return department;
};

const dbCode = (err: unknown) => {
    const e = err as { code?: string; cause?: { code?: string } } | null;
    return e?.cause?.code ?? e?.code;
};
const isDuplicateEntry = (err: unknown) => dbCode(err) === "ER_DUP_ENTRY";
const isStillReferenced = (err: unknown) => dbCode(err) === "ER_ROW_IS_REFERENCED_2";

const storeNameOf = async (storeId: string | null | undefined): Promise<string | null> => {
    if (!storeId) return null;
    const [store] = await db.select({ name: stores.name }).from(stores).where(eq(stores.id, storeId)).limit(1);
    if (!store) throw AppError.badRequest("That store no longer exists. Pick another one.");
    return store.name;
};

const takenMessage = (shortName: string, storeName: string | null) =>
    storeName ? `${storeName} already has a department called ${shortName}` : `There is already a company-wide department called ${shortName}`;

const countOf = async (query: Promise<{ n: number }[]>) => Number((await query)[0]?.n ?? 0);

const departmentBlockers = async (department: { id: string; name: string }) => {
    const id = department.id;
    const [people, cats, openTickets, openTasks, templates] = await Promise.all([
        countOf(db.select({ n: sql<number>`count(*)` }).from(users).where(eq(users.departmentId, id))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(categories).where(eq(categories.departmentId, id))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(tickets)
            .where(and(eq(tickets.departmentId, id), ne(tickets.status, "CLOSED"), isNull(tickets.deletedAt)))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(tasks)
            .where(and(eq(tasks.departmentId, id), ne(tasks.status, "done"), isNull(tasks.deletedAt)))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(checklistTemplates)
            .where(and(eq(checklistTemplates.departmentId, id), isNull(checklistTemplates.deletedAt)))),
    ]);
    return describeBlockers(department.name, [
        { count: people, one: "person", many: "people" },
        { count: openTickets, one: "open ticket", many: "open tickets" },
        { count: openTasks, one: "open delegation", many: "open delegations" },
        { count: cats, one: "category", many: "categories" },
        { count: templates, one: "checklist template", many: "checklist templates" },
    ]);
};

export const departmentService = {
    async idsWithActiveHead() {
        const rows = await db.selectDistinct({ departmentId: users.departmentId }).from(users)
            .where(and(inArray(users.role, ["MANAGER", "SENIOR"]), eq(users.isActive, true), isNotNull(users.departmentId)));
        return rows.map((r) => r.departmentId as string);
    },

    async list(page?: number, limit?: number) {
        if (page && limit) {
            const [rows, totalRows] = await cached(cacheKey(CACHE_PREFIX, "page", page, limit), CACHE_TTL_SECONDS, () => Promise.all([
                db.select().from(departments).orderBy(asc(departments.name)).offset((page - 1) * limit).limit(limit),
                db.select({ count: sql<number>`count(*)` }).from(departments),
            ]));
            const total = Number(totalRows[0]?.count ?? 0);
            return {
                data: rows,
                meta: { page, limit, total, totalPages: Math.ceil(total / limit), hasNext: page * limit < total },
            };
        }

        const data = await cached(cacheKey(CACHE_PREFIX, "all"), CACHE_TTL_SECONDS, () =>
            db.select().from(departments).orderBy(asc(departments.name)));
        return { data };
    },

    async getById(id: string) {
        return getByIdOrThrow(id);
    },

    async create(input: CreateDepartmentInput, actorId: string) {
        const storeName = await storeNameOf(input.storeId);
        const shortName = shortDepartmentName(input.name, storeName);
        const id = createId();
        try {
            await db.insert(departments).values({
                id,
                name: fullDepartmentName(shortName, storeName),
                shortName,
                isActive: input.isActive,
                storeId: input.storeId ?? null,
                headOptional: input.headOptional ?? false,
                alarmReminders: input.alarmReminders ?? false,
                checklistNaAllowed: input.checklistNaAllowed ?? false,
                checklistGalleryAllowed: input.checklistGalleryAllowed ?? false,
                weekOffDays: normalizeWeekOff(input).weekOffDays ?? null,
            });
        } catch (err) {
            if (isDuplicateEntry(err)) throw AppError.conflict(takenMessage(shortName, storeName));
            throw err;
        }

        const created = await getByIdOrThrow(id);
        await auditService.record({ entityType: "Department", entityId: id, action: "CREATE", actorId, after: created });
        await dropCache();
        emitOrgChanged("department", id);
        return created;
    },

    async update(id: string, input: UpdateDepartmentInput, actorId: string) {
        const before = await getByIdOrThrow(id);

        const storeId = input.storeId === undefined ? before.storeId : input.storeId;
        const storeName = await storeNameOf(storeId);
        const typed = input.name === undefined ? before.shortName : shortDepartmentName(input.name, storeId === before.storeId ? null : await storeNameOf(before.storeId));
        const shortName = shortDepartmentName(typed, storeName);

        try {
            await db.update(departments)
                .set({ ...normalizeWeekOff(input), shortName, name: fullDepartmentName(shortName, storeName), updatedAt: new Date() })
                .where(eq(departments.id, id));
        } catch (err) {
            if (isDuplicateEntry(err)) throw AppError.conflict(takenMessage(shortName, storeName));
            throw err;
        }

        const after = await getByIdOrThrow(id);
        await auditService.record({ entityType: "Department", entityId: id, action: "UPDATE", actorId, before, after });
        await dropCache();
        emitOrgChanged("department", id);
        if (!sameWeekOff(before.weekOffDays, after.weekOffDays)) await refreshAfterOrgWeekOffChange("department", id, after.name);
        return after;
    },

    async remove(id: string, actorId: string) {
        const department = await getByIdOrThrow(id);
        const blocked = await departmentBlockers(department);
        if (blocked) throw AppError.conflict(blocked);
        try {
            await db.delete(departments).where(eq(departments.id, id));
        } catch (err) {
            if (isStillReferenced(err)) {
                throw AppError.conflict(`${department.name} is still used by older records, so it can't be deleted. Deactivate it instead.`);
            }
            throw err;
        }
        await auditService.record({ entityType: "Department", entityId: id, action: "DELETE", actorId, before: department });
        await dropCache();
        emitOrgChanged("department", id);
        return department;
    },

    /** A renamed store renames the full name of every department in it. */
    async renameForStore(storeId: string, storeName: string) {
        const inside = await db.select({ id: departments.id, shortName: departments.shortName }).from(departments).where(eq(departments.storeId, storeId));
        if (!inside.length) return;
        await db.transaction(async (tx) => {
            for (const d of inside) await tx.update(departments).set({ name: fullDepartmentName(d.shortName, storeName), updatedAt: new Date() }).where(eq(departments.id, d.id));
        });
        await dropCache();
        emitOrgChanged("department", storeId);
    },
};
