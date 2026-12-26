import { db } from "../../config/db.js";
import { departments, occupations, stores, users, categories } from "../../db/schema/core.js";
import { tickets, tasks, checklistTemplates } from "../../db/schema/index.js";
import { describeBlockers } from "../../utils/lookupModule.js";
import { eq, ne, and, asc, sql, or, isNull, inArray } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { AppError } from "../../utils/AppError.js";
import type { CreateDepartmentInput, UpdateDepartmentInput } from "./department.validation.js";
import { invalidateAuthUsers } from "../../middleware/auth/authCache.js";
import { DEPARTMENT_HEAD_ROLES } from "../../utils/roles.js";
import { auditService } from "../audit/audit.service.js";
import { cached, invalidate, cacheKey } from "../../config/queryCache.js";
import { emitOrgChanged } from "../../sockets/socket.js";
import { fitsInName, fullDepartmentName, shortDepartmentName } from "../../utils/departmentName.js";
import { dropParentOccupations, saveOccupations, withOccupations } from "./occupations.js";
import { normalizeWeekOff, refreshAfterOrgWeekOffChange, sameWeekOff } from "../users/orgWeekOff.js";

const CACHE_PREFIX = "lookup:Department";
const CACHE_TTL_SECONDS = 300;
const dropCache = () => invalidate(CACHE_PREFIX);

const getByIdOrThrow = async (id: string) => {
    const [department] = await db.select().from(departments).where(eq(departments.id, id)).limit(1);
    if (!department) throw AppError.notFound("Department not found");
    return (await withOccupations([department]))[0]!;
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

/** The department a sub-department goes inside. One level only, so the parent can't be a sub-department itself. */
const parentOf = async (parentId: string | null | undefined) => {
    if (!parentId) return null;
    const [parent] = await db.select().from(departments).where(eq(departments.id, parentId)).limit(1);
    if (!parent) throw AppError.badRequest("That department no longer exists. Pick another one.");
    if (parent.parentId) throw AppError.badRequest(`${parent.shortName} is a sub-department itself. Pick a main department.`);
    return parent;
};

/** What a head decides for is kept with their account, so it has to be read again when a department starts or stops reporting to theirs. */
const refreshHeadsOf = async (...departmentIds: (string | null)[]) => {
    const heads = await db.select({ id: users.id }).from(users)
        .where(and(inArray(users.role, DEPARTMENT_HEAD_ROLES), inArray(users.departmentId, departmentIds.filter((id): id is string => !!id))));
    await invalidateAuthUsers(...heads.map((h) => h.id));
};

/**
 * The department this one reports to. One level only: a department others report to can't report to another, and a
 * sub-department goes with the department around it.
 */
const reportsToOf = async (department: { id?: string; shortName: string; parentId: string | null }, wanted: string | null | undefined, before: string | null) => {
    if (!wanted || department.parentId) return null;
    if (wanted === department.id) throw AppError.badRequest("A department can't report to itself.");
    const [[target], [reporter]] = await Promise.all([
        db.select().from(departments).where(eq(departments.id, wanted)).limit(1),
        department.id ? db.select({ name: departments.name }).from(departments).where(eq(departments.reportsToId, department.id)).limit(1) : Promise.resolve([]),
    ]);
    if (!target) throw AppError.badRequest("The department it reports to no longer exists. Pick another one.");
    if (target.parentId) throw AppError.badRequest(`${target.name} is a sub-department. Pick a main department to report to.`);
    if (target.reportsToId) throw AppError.badRequest(`${target.name} reports to another department itself. Pick that one instead.`);
    if (!target.isActive && wanted !== before) throw AppError.badRequest(`${target.name} is inactive. Activate it first.`);
    if (reporter) throw AppError.badRequest(`${reporter.name} reports to ${department.shortName}, so ${department.shortName} can't report to another department.`);
    return wanted;
};

const nameWithin = (shortName: string, storeName: string | null, parentName?: string) => {
    if (!fitsInName(shortName, parentName)) throw AppError.badRequest(`${shortName} is too long together with ${parentName}. Use a shorter name.`);
    return fullDepartmentName(shortName, storeName, parentName);
};

const takenMessage = (shortName: string, storeName: string | null, parentName?: string) =>
    parentName ? `${parentName} already has a sub-department called ${shortName}` : storeName ? `${storeName} already has a department called ${shortName}` : `There is already a company-wide department called ${shortName}`;

const countOf = async (query: Promise<{ n: number }[]>) => Number((await query)[0]?.n ?? 0);

const departmentBlockers = async (department: { id: string; name: string }) => {
    const id = department.id;
    const [people, subs, reporting, cats, openTickets, openTasks, templates] = await Promise.all([
        countOf(db.select({ n: sql<number>`count(*)` }).from(users).where(eq(users.departmentId, id))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(departments).where(eq(departments.parentId, id))),
        countOf(db.select({ n: sql<number>`count(*)` }).from(departments).where(eq(departments.reportsToId, id))),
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
        { count: subs, one: "sub-department", many: "sub-departments" },
        { count: reporting, one: "department that reports to it", many: "departments that report to it" },
        { count: openTickets, one: "open ticket", many: "open tickets" },
        { count: openTasks, one: "open delegation", many: "open delegations" },
        { count: cats, one: "category", many: "categories" },
        { count: templates, one: "checklist template", many: "checklist templates" },
    ]);
};

export const departmentService = {
    async idsWithActiveHead() {
        const rows = await db.selectDistinct({ id: departments.id }).from(departments)
            .innerJoin(users, or(eq(users.departmentId, departments.id), eq(users.departmentId, departments.reportsToId)))
            .where(and(inArray(users.role, DEPARTMENT_HEAD_ROLES), eq(users.isActive, true)));
        return rows.map((r) => r.id);
    },

    async list(page?: number, limit?: number) {
        if (page && limit) {
            const [rows, totalRows] = await cached(cacheKey(CACHE_PREFIX, "page", page, limit), CACHE_TTL_SECONDS, () => Promise.all([
                db.select().from(departments).orderBy(asc(departments.name)).offset((page - 1) * limit).limit(limit).then(withOccupations),
                db.select({ count: sql<number>`count(*)` }).from(departments),
            ]));
            const total = Number(totalRows[0]?.count ?? 0);
            return {
                data: rows,
                meta: { page, limit, total, totalPages: Math.ceil(total / limit), hasNext: page * limit < total },
            };
        }

        const data = await cached(cacheKey(CACHE_PREFIX, "all"), CACHE_TTL_SECONDS, () =>
            db.select().from(departments).orderBy(asc(departments.name)).then(withOccupations));
        return { data };
    },

    async getById(id: string) {
        return getByIdOrThrow(id);
    },

    async create(input: CreateDepartmentInput, actorId: string) {
        const parent = await parentOf(input.parentId);
        if (parent && !parent.isActive) throw AppError.badRequest(`${parent.shortName} is inactive. Activate it first.`);
        const storeId = parent ? parent.storeId : input.storeId ?? null;
        const storeName = await storeNameOf(storeId);
        const shortName = shortDepartmentName(input.name, storeName);
        const name = nameWithin(shortName, storeName, parent?.shortName);
        const reportsToId = await reportsToOf({ shortName, parentId: parent?.id ?? null }, input.reportsToId, null);
        const id = createId();
        try {
            await db.transaction(async (tx) => {
                await tx.insert(departments).values({
                    id,
                    name,
                    shortName,
                    isActive: input.isActive,
                    storeId,
                    parentId: parent?.id ?? null,
                    reportsToId,
                    headOptional: input.headOptional ?? false,
                    alarmReminders: input.alarmReminders ?? false,
                    checklistNaAllowed: input.checklistNaAllowed ?? false,
                    checklistGalleryAllowed: input.checklistGalleryAllowed ?? false,
                    weekOffDays: normalizeWeekOff(input).weekOffDays ?? null,
                });
                if (input.occupations?.length) await saveOccupations(tx, id, input.occupations);
            });
        } catch (err) {
            if (isDuplicateEntry(err)) throw AppError.conflict(takenMessage(shortName, storeName, parent?.shortName));
            throw err;
        }

        const created = await getByIdOrThrow(id);
        if (created.reportsToId) await refreshHeadsOf(created.reportsToId);
        await auditService.record({ entityType: "Department", entityId: id, action: "CREATE", actorId, after: created });
        await dropCache();
        emitOrgChanged("department", id);
        return created;
    },

    async update(id: string, { occupations: wantedOccupations, ...input }: UpdateDepartmentInput, actorId: string) {
        const before = await getByIdOrThrow(id);
        const [subs, [reporter]] = await Promise.all([
            db.select({ id: departments.id, shortName: departments.shortName }).from(departments).where(eq(departments.parentId, id)),
            db.select({ name: departments.name }).from(departments).where(eq(departments.reportsToId, id)).limit(1),
        ]);

        const parentId = input.parentId === undefined ? before.parentId : input.parentId;
        if (parentId === id) throw AppError.badRequest("A department can't sit inside itself.");
        if (parentId && subs.length) throw AppError.badRequest(`${before.shortName} has sub-departments of its own, so it can't go inside another department.`);
        if (reporter && (parentId || (before.isActive && input.isActive === false))) {
            throw AppError.badRequest(`${reporter.name} reports to ${before.shortName}. Change that first, so its work still has someone to approve it.`);
        }
        const parent = await parentOf(parentId);
        if (parent && !parent.isActive && (input.isActive || parentId !== before.parentId)) throw AppError.badRequest(`${parent.shortName} is inactive. Activate it first.`);

        const storeId = parent ? parent.storeId : input.storeId === undefined ? before.storeId : input.storeId;
        const storeName = await storeNameOf(storeId);
        const typed = input.name === undefined ? before.shortName : shortDepartmentName(input.name, storeId === before.storeId ? null : await storeNameOf(before.storeId));
        const shortName = shortDepartmentName(typed, storeName);
        const name = nameWithin(shortName, storeName, parent?.shortName);
        const reportsToId = await reportsToOf({ id, shortName, parentId }, input.reportsToId === undefined ? before.reportsToId : input.reportsToId, before.reportsToId);
        const subNames = subs.map((sub) => ({ id: sub.id, name: nameWithin(sub.shortName, storeName, shortName) }));

        try {
            await db.transaction(async (tx) => {
                const updatedAt = new Date();
                await tx.update(departments).set({ ...normalizeWeekOff(input), parentId, reportsToId, storeId, shortName, name, updatedAt }).where(eq(departments.id, id));
                if (wantedOccupations) await saveOccupations(tx, id, wantedOccupations);
                if (before.parentId && before.parentId !== parentId) await dropParentOccupations(tx, id, before.parentId);
                // Sub-departments follow: same store, the new name around theirs, and hidden with it.
                for (const sub of subNames) {
                    await tx.update(departments)
                        .set({ name: sub.name, storeId, ...(input.isActive === false ? { isActive: false } : {}), updatedAt })
                        .where(eq(departments.id, sub.id));
                }
            });
        } catch (err) {
            if (isDuplicateEntry(err)) throw AppError.conflict(takenMessage(shortName, storeName, parent?.shortName));
            throw err;
        }

        const after = await getByIdOrThrow(id);
        if (after.reportsToId !== before.reportsToId) await refreshHeadsOf(before.reportsToId, after.reportsToId);
        await auditService.record({ entityType: "Department", entityId: id, action: "UPDATE", actorId, before, after });
        await dropCache();
        emitOrgChanged("department", id);
        if (!sameWeekOff(before.weekOffDays, after.weekOffDays)) await refreshAfterOrgWeekOffChange("department", id, after.name);
        return after;
    },

    /** Adds one occupation without touching the rest of the list; one that is already there is given back. */
    async addOccupation(departmentId: string, name: string, actorId: string) {
        await getByIdOrThrow(departmentId);
        const find = () => db.select({ id: occupations.id, name: occupations.name }).from(occupations)
            .where(and(eq(occupations.departmentId, departmentId), eq(occupations.name, name))).limit(1);
        const [existing] = await find();
        if (existing) return existing;
        const id = createId();
        try {
            await db.insert(occupations).values({ id, departmentId, name });
        } catch (err) {
            const [taken] = isDuplicateEntry(err) ? await find() : [];
            if (!taken) throw err;
            return taken;
        }
        await auditService.record({ entityType: "Department", entityId: departmentId, action: "UPDATE", actorId, after: { occupationAdded: name } });
        await dropCache();
        emitOrgChanged("department", departmentId);
        return { id, name };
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
        const inside = await db.select({ id: departments.id, shortName: departments.shortName, parentId: departments.parentId }).from(departments).where(eq(departments.storeId, storeId));
        if (!inside.length) return;
        const shortNames = new Map(inside.map((d) => [d.id, d.shortName]));
        await db.transaction(async (tx) => {
            for (const d of inside) await tx.update(departments).set({ name: fullDepartmentName(d.shortName, storeName, d.parentId && shortNames.get(d.parentId)), updatedAt: new Date() }).where(eq(departments.id, d.id));
        });
        await dropCache();
        emitOrgChanged("department", storeId);
    },
};
