import { eq, inArray, sql, type SQL, type SQLWrapper } from "drizzle-orm"
import { db } from "../../config/db.js"
import { checklistInstanceAssignees, checklistInstances, departments, users } from "../../db/schema/index.js"

/**
 * The departments whose heads look after a run: the ones its people are in and, for a critical run, the main
 * departments above them. headLooksAfterRunSql is the same rule for a query.
 */
export const headDepartmentIdsOf = async (run: { isCritical: boolean }, assigneeIds: string[]): Promise<Set<string>> => {
    if (!assigneeIds.length) return new Set()
    const rows = await db.select({ departmentId: users.departmentId, mainDepartmentId: departments.parentId })
        .from(users)
        .leftJoin(departments, eq(departments.id, users.departmentId))
        .where(inArray(users.id, assigneeIds))
    const ids = rows.flatMap((row) => (run.isCritical ? [row.departmentId, row.mainDepartmentId] : [row.departmentId]))
    return new Set(ids.filter((id): id is string => !!id))
}

/** Whether the head of this department looks after the run in the outer query. */
export const headLooksAfterRunSql = (departmentId: SQLWrapper | string): SQL => sql`EXISTS (
    SELECT 1 FROM ${checklistInstanceAssignees} ha
    JOIN ${users} hm ON hm.id = ha.userId
    LEFT JOIN ${departments} hd ON hd.id = hm.departmentId
    WHERE ha.instanceId = ${checklistInstances.id}
        AND (hm.departmentId = ${departmentId} OR (${checklistInstances.isCritical} = 1 AND hd.parentId = ${departmentId}))
)`
