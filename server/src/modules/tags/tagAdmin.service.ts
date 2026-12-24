import { count, inArray, sql } from "drizzle-orm"
import type { MySqlColumn } from "drizzle-orm/mysql-core"
import type { ResultSetHeader } from "mysql2"
import { db } from "../../config/db.js"
import { invalidate } from "../../config/queryCache.js"
import { tags, taskTags, todoTags } from "../../db/schema/task.js"
import { categorySubcategoryTags, categoryTags, ticketTags } from "../../db/schema/ticket.js"
import { AppError } from "../../utils/AppError.js"
import { duplicateGroups, tagUses, unusedTags, type TagLike } from "./tagDuplicates.js"

const dropCaches = async () => {
    await invalidate("lookup:Tag")
    await invalidate("lookup:Category")
}

type LinkTable = typeof ticketTags | typeof taskTags | typeof todoTags

const usageByTag = async (link: LinkTable): Promise<Map<string, number>> => {
    const rows = await db.select({ tagId: link.tagId, n: count() }).from(link).groupBy(link.tagId)
    return new Map(rows.map((row) => [row.tagId, Number(row.n)]))
}

export const listTagsWithUsage = async () => {
    const [rows, tickets, tasks, todos] = await Promise.all([
        db.select({ id: tags.id, name: tags.name, color: tags.color, icon: tags.icon }).from(tags).orderBy(tags.name),
        usageByTag(ticketTags),
        usageByTag(taskTags),
        usageByTag(todoTags),
    ])
    return rows.map((row) => ({
        ...row,
        tickets: tickets.get(row.id) ?? 0,
        tasks: tasks.get(row.id) ?? 0,
        todos: todos.get(row.id) ?? 0,
    })) satisfies TagLike[]
}

export const tagCleanupReport = async () => {
    const all = await listTagsWithUsage()
    return { tags: all, duplicates: duplicateGroups(all), unused: unusedTags(all) }
}

const assertKnown = (ids: string[], known: Set<string>) => {
    const missing = ids.filter((id) => !known.has(id))
    if (missing.length) throw AppError.badRequest("Some of those labels no longer exist. Reload the page and try again.")
}

export const deleteUnusedTags = async (ids: string[]) => {
    const all = await listTagsWithUsage()
    assertKnown(ids, new Set(all.map((tag) => tag.id)))
    const byId = new Map(all.map((tag) => [tag.id, tag]))
    const removable = ids.filter((id) => { const tag = byId.get(id); return tag ? tagUses(tag) === 0 : false })
    const removing = new Set(removable)
    const keptIds = ids.filter((id) => !removing.has(id))
    const kept = keptIds.map((id) => byId.get(id)!.name)
    if (removable.length) {
        await db.delete(categoryTags).where(inArray(categoryTags.tagId, removable))
        await db.delete(categorySubcategoryTags).where(inArray(categorySubcategoryTags.tagId, removable))
        await db.delete(tags).where(inArray(tags.id, removable))
        await dropCaches()
    }
    return { deleted: removable.length, kept, keptIds }
}

export const mergeTags = async (fromIds: string[], intoId: string) => {
    const sources = fromIds.filter((id) => id !== intoId)
    if (!sources.length) throw AppError.badRequest("Pick at least one other label to merge in.")
    const all = await listTagsWithUsage()
    assertKnown([...sources, intoId], new Set(all.map((tag) => tag.id)))

    const { movedTickets, movedTasks } = await db.transaction(async (tx) => {
        const move = async (link: LinkTable, owner: MySqlColumn) => {
            const ownerId = sql.identifier(owner.name)
            // A ticket holding several of the old spellings gets the kept label once, and one that has it already is left alone.
            const [result] = await tx.execute<ResultSetHeader>(sql`
                INSERT INTO ${link} (id, ${ownerId}, tagId, createdAt)
                SELECT UUID(), old.${ownerId}, ${intoId}, MIN(old.createdAt) FROM ${link} old
                WHERE ${inArray(sql`old.tagId`, sources)}
                    AND NOT EXISTS (SELECT 1 FROM ${link} kept WHERE kept.${ownerId} = old.${ownerId} AND kept.tagId = ${intoId})
                GROUP BY old.${ownerId}`)
            return result.affectedRows
        }
        const moved = {
            movedTickets: await move(ticketTags, ticketTags.ticketId),
            movedTasks: await move(taskTags, taskTags.taskId),
        }
        await move(todoTags, todoTags.todoId)

        await tx.delete(categoryTags).where(inArray(categoryTags.tagId, sources))
        await tx.delete(categorySubcategoryTags).where(inArray(categorySubcategoryTags.tagId, sources))
        // The old links to tickets, delegations and to-dos go with their labels: those foreign keys cascade.
        await tx.delete(tags).where(inArray(tags.id, sources))
        return moved
    })
    await dropCaches()
    return { merged: sources.length, movedTickets, movedTasks }
}
