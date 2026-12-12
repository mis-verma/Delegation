export type ChecklistPersonRole = "assignee" | "reviewer"
export type ChecklistPerson = { id: string; name: string; role: ChecklistPersonRole }
export type ChecklistPersonRow = { definitionId: string; userId: string; name: string | null; role: ChecklistPersonRole }

/**
 * One list per checklist, each person once. Someone who both fills and reviews it is listed as the
 * one filling it, since that is what a search by person is usually after.
 */
export const mergeChecklistPeople = (rows: ChecklistPersonRow[]): Map<string, ChecklistPerson[]> => {
    const byChecklist = new Map<string, Map<string, ChecklistPerson>>()
    for (const row of rows) {
        const name = row.name?.trim()
        if (!name) continue
        let people = byChecklist.get(row.definitionId)
        if (!people) {
            people = new Map()
            byChecklist.set(row.definitionId, people)
        }
        if (people.get(row.userId)?.role !== "assignee") people.set(row.userId, { id: row.userId, name, role: row.role })
    }
    const out = new Map<string, ChecklistPerson[]>()
    for (const [id, people] of byChecklist) {
        out.set(id, [...people.values()].sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "assignee" ? -1 : 1)))
    }
    return out
}
