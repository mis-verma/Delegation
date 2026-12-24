import { groupValues } from "../../utils/groupBy.js"

export interface TagLike {
    id: string
    name: string
    tickets: number
    tasks: number
    todos: number
}

export interface DuplicateGroup {
    key: string
    keep: TagLike
    merge: TagLike[]
}

export const labelKey = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "")

export const tagUses = (tag: TagLike) => tag.tickets + tag.tasks + tag.todos

const betterKeeper = (a: TagLike, b: TagLike): TagLike => {
    if (tagUses(a) !== tagUses(b)) return tagUses(a) > tagUses(b) ? a : b
    if (a.name.length !== b.name.length) return a.name.length > b.name.length ? a : b
    return a.name.localeCompare(b.name) <= 0 ? a : b
}

export const duplicateGroups = (tags: readonly TagLike[]): DuplicateGroup[] => {
    const keyed = tags.map((tag) => ({ tag, key: labelKey(tag.name) })).filter((entry) => entry.key)
    const byKey = groupValues(keyed, (entry) => entry.key, (entry) => entry.tag)
    const groups: DuplicateGroup[] = []
    for (const [key, members] of byKey) {
        if (members.length < 2) continue
        const keep = members.reduce(betterKeeper)
        groups.push({ key, keep, merge: members.filter((tag) => tag.id !== keep.id) })
    }
    return groups.sort((a, b) => b.merge.length - a.merge.length || a.keep.name.localeCompare(b.keep.name))
}

export const unusedTags = (tags: readonly TagLike[]): TagLike[] => tags.filter((tag) => tagUses(tag) === 0)
