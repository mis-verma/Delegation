import { db } from "../../config/db.js";
import { categories, categoryAssignees, categorySubcategories, departments, users } from "../../db/schema/core.js";
import { tickets } from "../../db/schema/ticket.js";
import { eq, and, ne, asc, inArray, notInArray, sql } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { AppError } from "../../utils/AppError.js";
import type { BulkUpdateCategoriesInput, CreateCategoryInput, UpdateCategoryInput, CreateSubcategoryInput, UpdateSubcategoryInput } from "./category.validation.js";
import { auditService } from "../audit/audit.service.js";
import { cached, invalidate, cacheKey } from "../../config/queryCache.js";

const CACHE_PREFIX = "lookup:Category";
const CACHE_TTL_SECONDS = 300;
const dropCache = () => invalidate(CACHE_PREFIX);

type CategoryRow = typeof categories.$inferSelect;

const attachRelations = async (rows: CategoryRow[]) => {
    if (rows.length === 0) return [];

    const departmentIds = [...new Set(rows.map((r) => r.departmentId))];
    const departmentRows = departmentIds.length
        ? await db.select({ id: departments.id, name: departments.name }).from(departments).where(inArray(departments.id, departmentIds))
        : [];
    const departmentById = new Map(departmentRows.map((d) => [d.id, d]));

    const categoryIds = rows.map((r) => r.id);
    const assigneeRows = await db.select({
        categoryId: categoryAssignees.categoryId,
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
    })
        .from(categoryAssignees)
        .innerJoin(users, eq(categoryAssignees.userId, users.id))
        .where(inArray(categoryAssignees.categoryId, categoryIds));

    const subcategoryRows = await db.select().from(categorySubcategories)
        .where(inArray(categorySubcategories.categoryId, categoryIds))
        .orderBy(asc(categorySubcategories.sortOrder), asc(categorySubcategories.name));
    const subcategoriesByCategory = new Map<string, typeof subcategoryRows>();
    for (const row of subcategoryRows) {
        const list = subcategoriesByCategory.get(row.categoryId) ?? [];
        list.push(row);
        subcategoriesByCategory.set(row.categoryId, list);
    }

    const assigneesByCategory = new Map<string, typeof assigneeRows>();
    for (const row of assigneeRows) {
        const { categoryId } = row;
        const list = assigneesByCategory.get(categoryId) ?? [];
        list.push(row);
        assigneesByCategory.set(categoryId, list);
    }

    return rows.map((row) => {
        const assignees = (assigneesByCategory.get(row.id) ?? []).map(({ categoryId, ...user }) => user);
        return {
            ...row,
            department: departmentById.get(row.departmentId) ?? null,
            assigneeIds: assignees.map((u) => u.id),
            assignees,
            subcategories: subcategoriesByCategory.get(row.id) ?? [],
        };
    });
};

const getByIdOrThrow = async (id: string) => {
    const [category] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
    if (!category) throw AppError.notFound("Category not found");
    const [mapped] = await attachRelations([category]);
    if (!mapped) throw AppError.notFound("Category not found");
    return mapped;
};

const getSubcategoryOrThrow = async (categoryId: string, id: string) => {
    const [row] = await db.select().from(categorySubcategories)
        .where(and(eq(categorySubcategories.id, id), eq(categorySubcategories.categoryId, categoryId))).limit(1);
    if (!row) throw AppError.notFound("Subcategory not found");
    return row;
};

const chosen = (ids: readonly (string | null | undefined)[]) => [...new Set(ids.filter((id): id is string => !!id))];

const assertActivePeople = async (ids: readonly (string | null | undefined)[]) => {
    const wanted = chosen(ids);
    if (!wanted.length) return;
    const found = await db.select({ id: users.id }).from(users).where(and(inArray(users.id, wanted), eq(users.isActive, true)));
    if (found.length !== wanted.length) throw AppError.badRequest("Someone you picked is not active any more. Pick another person.");
};

const assertDepartments = async (ids: readonly (string | null | undefined)[]) => {
    const wanted = chosen(ids);
    if (!wanted.length) return;
    const found = await db.select({ id: departments.id }).from(departments).where(inArray(departments.id, wanted));
    if (found.length !== wanted.length) throw AppError.badRequest("That department no longer exists. Pick another one.");
};

const assertSubcategoryNameFree = async (categoryId: string, name: string, exceptId?: string) => {
    const conditions = [eq(categorySubcategories.categoryId, categoryId), eq(categorySubcategories.name, name)];
    if (exceptId) conditions.push(ne(categorySubcategories.id, exceptId));
    const [clash] = await db.select({ id: categorySubcategories.id }).from(categorySubcategories).where(and(...conditions)).limit(1);
    if (clash) throw AppError.conflict(`"${name}" is already a subcategory of this category.`);
};

export const categoryService = {
    async createSubcategory(categoryId: string, input: CreateSubcategoryInput, actorId: string) {
        await getByIdOrThrow(categoryId);
        await assertSubcategoryNameFree(categoryId, input.name);
        await assertActivePeople([input.assigneeId]);
        await assertDepartments([input.departmentId]);
        const id = createId();
        const [last] = await db.select({ top: sql<number>`COALESCE(MAX(${categorySubcategories.sortOrder}), -1)` })
            .from(categorySubcategories).where(eq(categorySubcategories.categoryId, categoryId));
        await db.transaction(async (tx) => {
            await tx.insert(categorySubcategories).values({
                id,
                categoryId,
                name: input.name,
                priority: input.priority ?? null,
                tatHours: input.tatHours ?? null,
                assigneeId: input.assigneeId ?? null,
                departmentId: input.departmentId ?? null,
                isActive: input.isActive ?? true,
                sortOrder: input.sortOrder ?? Number(last?.top ?? -1) + 1,
            });
        });
        const created = await getSubcategoryOrThrow(categoryId, id);
        await auditService.record({ entityType: "CategorySubcategory", entityId: id, action: "CREATE", actorId, after: created });
        await dropCache();
        return created;
    },

    async updateSubcategory(categoryId: string, id: string, input: UpdateSubcategoryInput, actorId: string) {
        const before = await getSubcategoryOrThrow(categoryId, id);
        if (input.name !== undefined && input.name !== before.name) await assertSubcategoryNameFree(categoryId, input.name, id);
        if (input.assigneeId !== undefined) await assertActivePeople([input.assigneeId]);
        if (input.departmentId !== undefined) await assertDepartments([input.departmentId]);
        await db.transaction(async (tx) => {
            await tx.update(categorySubcategories).set({ ...input, updatedAt: new Date() }).where(eq(categorySubcategories.id, id));
        });
        const after = await getSubcategoryOrThrow(categoryId, id);
        await auditService.record({ entityType: "CategorySubcategory", entityId: id, action: "UPDATE", actorId, before, after });
        await dropCache();
        return after;
    },

    async removeSubcategory(categoryId: string, id: string, actorId: string) {
        const row = await getSubcategoryOrThrow(categoryId, id);
        const [filed] = await db.select({ count: sql<number>`count(*)` }).from(tickets).where(eq(tickets.subcategoryId, id));
        const count = Number(filed?.count ?? 0);
        if (count > 0) {
            throw AppError.conflict(`${count} ${count === 1 ? "ticket was" : "tickets were"} filed under "${row.name}", so it can't be deleted. Turn it off instead and it stops showing on new tickets.`);
        }
        await db.delete(categorySubcategories).where(eq(categorySubcategories.id, id));
        await auditService.record({ entityType: "CategorySubcategory", entityId: id, action: "DELETE", actorId, before: row });
        await dropCache();
        return row;
    },

    async list() {
        return cached(cacheKey(CACHE_PREFIX, "all"), CACHE_TTL_SECONDS, async () => {
            const rows = await db.select().from(categories).orderBy(asc(categories.name));
            return attachRelations(rows);
        });
    },

    async listForExport() {
        const all = await categoryService.list();
        const deptIds = new Set<string>();
        const userIds = new Set<string>();
        for (const category of all) for (const sub of category.subcategories) {
            if (sub.departmentId) deptIds.add(sub.departmentId);
            if (sub.assigneeId) userIds.add(sub.assigneeId);
        }
        const [deptRows, userRows] = await Promise.all([
            deptIds.size ? db.select({ id: departments.id, name: departments.name }).from(departments).where(inArray(departments.id, [...deptIds])) : [],
            userIds.size ? db.select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, [...userIds])) : [],
        ]);
        const deptName = new Map(deptRows.map((d) => [d.id, d.name]));
        const userEmail = new Map(userRows.map((u) => [u.id, u.email]));
        return all.map((category) => ({
            ...category,
            subcategories: category.subcategories.map((sub) => ({
                ...sub,
                departmentName: sub.departmentId ? deptName.get(sub.departmentId) ?? null : null,
                assigneeEmail: sub.assigneeId ? userEmail.get(sub.assigneeId) ?? null : null,
            })),
        }));
    },

    async getById(id: string) {
        return getByIdOrThrow(id);
    },

    async create(input: CreateCategoryInput, actorId: string) {
        const [existing] = await db.select({ id: categories.id }).from(categories).where(eq(categories.name, input.name)).limit(1);
        if (existing) throw AppError.conflict(`There is already a category called "${input.name}".`);
        const subcategories = input.subcategories ?? [];
        await assertDepartments([input.departmentId, ...subcategories.map((sub) => sub.departmentId)]);
        await assertActivePeople(subcategories.map((sub) => sub.assigneeId));

        const id = createId();
        await db.transaction(async (tx) => {
            await tx.insert(categories).values({
                id,
                name: input.name,
                departmentId: input.departmentId,
                tatHours: input.tatHours ?? null,
                priority: input.priority ?? null,
                icon: input.icon ?? null,
                isActive: input.isActive ?? true,
            });

            if (subcategories.length) {
                await tx.insert(categorySubcategories).values(subcategories.map((sub, index) => ({
                    categoryId: id,
                    name: sub.name,
                    priority: sub.priority ?? null,
                    tatHours: sub.tatHours ?? null,
                    assigneeId: sub.assigneeId ?? null,
                    departmentId: sub.departmentId ?? null,
                    isActive: sub.isActive ?? true,
                    sortOrder: sub.sortOrder ?? index,
                })));
            }

            if (input.assigneeIds?.length) {
                const uniqueAssigneeIds = [...new Set(input.assigneeIds)];
                await tx.insert(categoryAssignees).values(
                    uniqueAssigneeIds.map((userId) => ({ categoryId: id, userId })),
                );
            }
        });

        const created = await getByIdOrThrow(id);
        await auditService.record({ entityType: "Category", entityId: id, action: "CREATE", actorId, after: created });
        await dropCache();
        return created;
    },

    async update(id: string, input: UpdateCategoryInput, actorId: string) {
        const before = await getByIdOrThrow(id);
        if (input.name !== undefined && input.name !== before.name) {
            const [clash] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.name, input.name), ne(categories.id, id))).limit(1);
            if (clash) throw AppError.conflict(`There is already a category called "${input.name}".`);
        }

        const { assigneeIds, ...rest } = input;

        await db.transaction(async (tx) => {
            await tx.update(categories).set({ ...rest, updatedAt: new Date() }).where(eq(categories.id, id));

            if (assigneeIds !== undefined) {
                await tx.delete(categoryAssignees).where(eq(categoryAssignees.categoryId, id));
                if (assigneeIds.length) {
                    const uniqueAssigneeIds = [...new Set(assigneeIds)];
                    await tx.insert(categoryAssignees).values(
                        uniqueAssigneeIds.map((userId) => ({ categoryId: id, userId })),
                    );
                }
            }
        });

        const after = await getByIdOrThrow(id);
        await auditService.record({ entityType: "Category", entityId: id, action: "UPDATE", actorId, before, after });
        await dropCache();
        return after;
    },

    /** One change on many categories, all or nothing. */
    async bulkUpdate({ ids, change }: BulkUpdateCategoriesInput, actorId: string) {
        const { assigneeIds, ...rest } = change;
        await assertDepartments([rest.departmentId]);
        await assertActivePeople(assigneeIds ?? []);
        const rows = await db.select().from(categories).where(inArray(categories.id, ids));
        if (rows.length !== ids.length) throw AppError.notFound("Some of these categories no longer exist. Refresh the page and pick them again.");
        const before = await attachRelations(rows);
        const people = assigneeIds && [...new Set(assigneeIds)];

        await db.transaction(async (tx) => {
            await tx.update(categories).set({ ...rest, updatedAt: new Date() }).where(inArray(categories.id, ids));
            if (rest.departmentId && !people) {
                const team = tx.select({ id: users.id }).from(users).where(eq(users.departmentId, rest.departmentId));
                await tx.delete(categoryAssignees).where(and(inArray(categoryAssignees.categoryId, ids), notInArray(categoryAssignees.userId, team)));
            }
            if (people) {
                await tx.delete(categoryAssignees).where(inArray(categoryAssignees.categoryId, ids));
                if (people.length) await tx.insert(categoryAssignees).values(ids.flatMap((categoryId) => people.map((userId) => ({ categoryId, userId }))));
            }
        });

        await dropCache();
        const after = await attachRelations(await db.select().from(categories).where(inArray(categories.id, ids)));
        const afterById = new Map(after.map((row) => [row.id, row]));
        await Promise.all(before.map((row) => auditService.record({
            entityType: "Category", entityId: row.id, action: "UPDATE", actorId, before: row, after: afterById.get(row.id),
        })));
        return { updated: ids.length };
    },

    async remove(id: string, actorId: string, options: { detachTickets?: boolean } = {}) {
        const category = await getByIdOrThrow(id);
        const [filed] = await db.select({ count: sql<number>`count(*)` }).from(tickets).where(eq(tickets.categoryId, id));
        const count = Number(filed?.count ?? 0);
        if (count > 0 && options.detachTickets) {
            await db.transaction(async (tx) => {
                await tx.update(tickets).set({ categoryId: null, subcategoryId: null }).where(eq(tickets.categoryId, id));
                await tx.delete(categories).where(eq(categories.id, id));
            });
            await auditService.record({ entityType: "Category", entityId: id, action: "DELETE", actorId, before: category, after: { detachedTickets: count } });
            await dropCache();
            return category;
        }
        if (count > 0) {
            throw AppError.conflict(`${count} ${count === 1 ? "ticket was" : "tickets were"} filed under "${category.name}", so it can't be deleted. Turn it off instead and it stops showing on new tickets.`);
        }
        await db.delete(categories).where(eq(categories.id, id));
        await auditService.record({ entityType: "Category", entityId: id, action: "DELETE", actorId, before: category });
        await dropCache();
        return category;
    }
};
