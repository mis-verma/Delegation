import { db } from "../../config/db.js"
import { todos, type TODO_PRIORITIES } from "../../db/schema/task.js"
import { eq, and, desc, sql, inArray } from "drizzle-orm"
import { createId } from "@paralleldrive/cuid2"
import { AppError } from "../../utils/AppError.js"
import { cached, cacheKey, invalidateKeys } from "../../config/queryCache.js"
import { orgDayStartUtc } from "../../utils/orgDay.js"
import { utcSql } from "../checklistInstances/checklistReportRange.js"
import { addTodoTags, replaceTodoTags, withTags } from "./todoTags.js"
import type { CreateTodoInput, ImportTodosInput, RestoreTodosInput, UpdateTodoInput } from "./todo.validation.js"

export type TodoSummaryRow = {
    total: number
    pending: number
    newToday: number
    due: number
    overdue: number
    completed: number
}

const TODO_SUMMARY_PREFIX = "todo-summary"
const SUMMARY_TTL_SECONDS = 10
const dropTodoSummary = (userId: string) => invalidateKeys(cacheKey(TODO_SUMMARY_PREFIX, userId))

const MAX_TODOS_PER_LIST = 1000

const readTodo = async (id: string) => {
    const [todo] = await withTags(await db.select().from(todos).where(eq(todos.id, id)).limit(1))
    return todo
}

export const todoService = {
    async listForUser(userId: string, limit?: number) {
        const query = db.select().from(todos).where(eq(todos.userId, userId)).orderBy(desc(todos.createdAt))
        return withTags(await query.limit(limit ?? MAX_TODOS_PER_LIST))
    },

    async summary(userId: string): Promise<TodoSummaryRow> {
        return cached(cacheKey(TODO_SUMMARY_PREFIX, userId), SUMMARY_TTL_SECONDS, async () => {
            const [row] = await db.select({
                total: sql<number>`COUNT(*)`,
                completed: sql<number>`SUM(CASE WHEN ${todos.completed} THEN 1 ELSE 0 END)`,
                overdue: sql<number>`SUM(CASE WHEN NOT ${todos.completed} AND ${todos.dueDate} IS NOT NULL AND ${todos.dueDate} < ${utcSql(new Date())} THEN 1 ELSE 0 END)`,
                newToday: sql<number>`SUM(CASE WHEN ${todos.createdAt} >= ${utcSql(orgDayStartUtc())} THEN 1 ELSE 0 END)`,
            }).from(todos).where(eq(todos.userId, userId))

            const total = Number(row?.total ?? 0)
            const completed = Number(row?.completed ?? 0)
            const overdue = Number(row?.overdue ?? 0)
            return {
                total,
                pending: total - completed,
                newToday: Number(row?.newToday ?? 0),
                due: total - completed - overdue,
                overdue,
                completed,
            }
        })
    },

    async create(userId: string, input: CreateTodoInput) {
        const id = createId();
        await db.transaction(async (tx) => {
            await tx.insert(todos).values({
                id,
                userId,
                text: input.text,
                dueDate: input.dueDate ? new Date(input.dueDate) : null,
                ...(input.priority !== undefined ? { priority: input.priority } : {}),
            });
            await addTodoTags(tx, [{ todoId: id, tagIds: input.tagIds ?? [] }])
        })
        await dropTodoSummary(userId)
        return readTodo(id)
    },

    async update(id: string, userId: string, input: UpdateTodoInput) {
        const [existing] = await db.select().from(todos).where(and(eq(todos.id, id), eq(todos.userId, userId))).limit(1);
        if (!existing) throw AppError.notFound('Todo not found')

        await db.transaction(async (tx) => {
            await tx.update(todos).set({
                ...(input.text !== undefined ? { text: input.text } : {}),
                ...(input.completed !== undefined ? { completed: input.completed } : {}),
                ...(input.dueDate !== undefined ? { dueDate: input.dueDate ? new Date(input.dueDate) : null } : {}),
                ...(input.priority !== undefined ? { priority: input.priority } : {}),
                // A changed due date, or reopening a done to-do, means the due-soon/overdue reminders should run again.
                ...(input.dueDate !== undefined || input.completed === false ? { dueSoonNotifiedAt: null, overdueNotifiedAt: null } : {}),
                updatedAt: new Date(),
            }).where(eq(todos.id, id));
            if (input.tagIds !== undefined) await replaceTodoTags(tx, id, input.tagIds)
        })
        await dropTodoSummary(userId)
        return readTodo(id)
    },

    async remove(id: string, userId: string) {
        const [existing] = await db.select().from(todos).where(and(eq(todos.id, id), eq(todos.userId, userId))).limit(1);
        if (!existing) throw AppError.notFound('Todo not found')
        await db.delete(todos).where(eq(todos.id, id));
        await dropTodoSummary(userId)
    },

    async clearCompleted(userId: string, ids: string[]) {
        const [result] = await db.delete(todos).where(and(eq(todos.userId, userId), eq(todos.completed, true), inArray(todos.id, ids)))
        await dropTodoSummary(userId)
        return { deleted: result.affectedRows }
    },

    async restore(userId: string, input: RestoreTodosInput["todos"]) {
        const restored = await insertMany(userId, input)
        return { restored }
    },

    async importMany(userId: string, input: ImportTodosInput["todos"]) {
        const imported = await insertMany(userId, input)
        return { imported }
    },
}

type NewTodoItem = {
    text: string
    completed: boolean
    dueDate?: string | null
    priority?: (typeof TODO_PRIORITIES)[number]
    createdAt?: string
    tagIds?: string[]
}

const insertMany = async (userId: string, items: NewTodoItem[]): Promise<number> => {
    const now = new Date()
    const rows = items.map((item) => ({
        id: createId(),
        userId,
        text: item.text,
        completed: item.completed,
        dueDate: item.dueDate ? new Date(item.dueDate) : null,
        ...(item.priority !== undefined ? { priority: item.priority } : {}),
        createdAt: item.createdAt ? new Date(item.createdAt) : now,
        updatedAt: now,
    }))
    await db.transaction(async (tx) => {
        await tx.insert(todos).values(rows)
        await addTodoTags(tx, items.map((item, index) => ({ todoId: rows[index]!.id, tagIds: item.tagIds ?? [] })))
    })
    await dropTodoSummary(userId)
    return rows.length
}
