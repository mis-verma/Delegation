import { and, eq, sql, type SQL, type SQLWrapper } from "drizzle-orm"
import { db } from "../../config/db.js"
import { departments } from "../../db/schema/core.js"

/*
 * A department answers for itself and for the departments that report to it (Department.reportsToId): their people,
 * checklists and score count in it, while each person keeps the name of their own department.
 */

/** Whether this department id column is the given department or one that reports to it. */
export const inTeamOf = (column: SQLWrapper, departmentId: string): SQL =>
    sql`${column} IN (SELECT td.id FROM ${departments} td WHERE td.id = ${departmentId} OR td.reportsToId = ${departmentId})`

/** Whether this head's department is the given one, or the one it reports to. */
export const answersFor = async (headDepartmentId: string | null | undefined, departmentId: string | null | undefined): Promise<boolean> => {
    if (!headDepartmentId || !departmentId) return false
    if (headDepartmentId === departmentId) return true
    const [row] = await db.select({ id: departments.id }).from(departments)
        .where(and(eq(departments.id, departmentId), eq(departments.reportsToId, headDepartmentId)))
        .limit(1)
    return !!row
}

/** What a report was narrowed to. Asked for one department, its whole team is that department; asked for one store, work stays with the department that did it. */
type CountedFor = { departmentId?: string; storeId?: string }

/** The department whose figures the work of this one counts in. */
export const countsIn = (department: { id: string; reportsToId: string | null }, { departmentId, storeId }: CountedFor): string => {
    const { id, reportsToId } = department
    if (departmentId) return reportsToId === departmentId ? departmentId : id
    return storeId ? id : reportsToId ?? id
}

/** countsIn for a query: `alias` names a joined Department row that the query already keeps to the team. */
export const countsInSql = (alias: SQL, { departmentId, storeId }: CountedFor): SQL =>
    departmentId ? sql`${departmentId}` : storeId ? sql`${alias}.id` : sql`COALESCE(${alias}.reportsToId, ${alias}.id)`
