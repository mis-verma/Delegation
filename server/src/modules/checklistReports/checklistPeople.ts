export type ChecklistPersonRole = "assignee" | "reviewer"
export type ChecklistPerson = { name: string; role: ChecklistPersonRole }
export type ChecklistPersonRow = { definitionId: string; name: string | null; role: ChecklistPersonRole }

/**
 * One list per checklist, each name once. Someone who both fills and reviews it is listed as the
 * one filling it, since that is what a search by person is usually after.
 */
export const mergeChecklistPeople = (rows: ChecklistPersonRow[]): Map<string, ChecklistPerson[]> => {
    const byChecklist = new Map<string, Map<string, ChecklistPersonRole>>()
    for (const row of rows) {
        const name = row.name?.trim()
        if (!name) continue
        let names = byChecklist.get(row.definitionId)
        if (!names) {
            names = new Map()
            byChecklist.set(row.definitionId, names)
        }
        if (names.get(name) !== "assignee") names.set(name, row.role)
    }
    const out = new Map<string, ChecklistPerson[]>()
    for (const [id, names] of byChecklist) {
        out.set(
            id,
            [...names].map(([name, role]) => ({ name, role })).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "assignee" ? -1 : 1)),
        )
    }
    return out
}
