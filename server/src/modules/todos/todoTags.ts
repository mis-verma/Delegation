import { asc, eq, inArray } from "drizzle-orm"
import { db } from "../../config/db.js"
import { tags, todoTags, type todos } from "../../db/schema/task.js"
import { groupBy } from "../../utils/groupBy.js"
import type { TagSummary } from "../tags/tagSummary.js"

type Executor = Pick<typeof db, "select" | "insert" | "delete">
type TodoRow = typeof todos.$inferSelect

export const withTags = async <T extends TodoRow>(rows: T[]): Promise<(T & { tags: TagSummary[] })[]> => {
    if (!rows.length) return []
    const links = await db.select({ todoId: todoTags.todoId, id: tags.id, name: tags.name, color: tags.color, icon: tags.icon })
        .from(todoTags)
        .innerJoin(tags, eq(todoTags.tagId, tags.id))
        .where(inArray(todoTags.todoId, rows.map((row) => row.id)))
        .orderBy(asc(tags.name))
    const byTodo = groupBy(links, (link) => link.todoId)
    return rows.map((row) => ({ ...row, tags: (byTodo.get(row.id) ?? []).map(({ id, name, color, icon }) => ({ id, name, color, icon })) }))
}

/** Adds labels to new to-dos. A label deleted in the meantime is left out instead of failing the save. */
export const addTodoTags = async (executor: Executor, items: readonly { todoId: string; tagIds: readonly string[] }[]) => {
    const wanted = [...new Set(items.flatMap((item) => item.tagIds))]
    if (!wanted.length) return
    const existing = new Set((await executor.select({ id: tags.id }).from(tags).where(inArray(tags.id, wanted))).map((tag) => tag.id))
    const links = items.flatMap(({ todoId, tagIds }) =>
        [...new Set(tagIds)].filter((id) => existing.has(id)).map((tagId) => ({ todoId, tagId })))
    if (links.length) await executor.insert(todoTags).values(links)
}

export const replaceTodoTags = async (executor: Executor, todoId: string, tagIds: readonly string[]) => {
    await executor.delete(todoTags).where(eq(todoTags.todoId, todoId))
    await addTodoTags(executor, [{ todoId, tagIds }])
}
