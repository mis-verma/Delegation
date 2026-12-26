import { eq, inArray, sql, type SQL, type SQLWrapper } from "drizzle-orm"
import { alias } from "drizzle-orm/mysql-core"
import { db } from "../../config/db.js"
import { checklistDefinitionAssignees, checklistDefinitions, checklistInstanceAssignees, checklistInstances, departments, users } from "../../db/schema/index.js"

const mainDepartments = alias(departments, "md")

/**
 * The departments whose heads look after a run: the ones its people are in, the ones those report to and, for a
 * critical run, the same for the main departments above them. headLooksAfterRunSql is the same rule for a query.
 */
export const headDepartmentIdsOf = async (run: { isCritical: boolean }, assigneeIds: string[]): Promise<Set<string>> => {
    if (!assigneeIds.length) return new Set()
    const rows = await db.select({ departmentId: users.departmentId, reportsToId: departments.reportsToId, mainDepartmentId: departments.parentId, mainReportsToId: mainDepartments.reportsToId })
        .from(users)
        .leftJoin(departments, eq(departments.id, users.departmentId))
        .leftJoin(mainDepartments, eq(mainDepartments.id, departments.parentId))
        .where(inArray(users.id, assigneeIds))
    const ids = rows.flatMap((row) => [row.departmentId, row.reportsToId, ...(run.isCritical ? [row.mainDepartmentId, row.mainReportsToId] : [])])
    return new Set(ids.filter((id): id is string => !!id))
}

/** `people` is the table of who fills it, joined as `ha` on `link`. */
const headLooksAfterSql = ({ people, link, isCritical }: { people: SQLWrapper; link: SQL; isCritical: SQLWrapper }, departmentId: SQLWrapper | string): SQL => sql`EXISTS (
    SELECT 1 FROM ${people} ha
    JOIN ${users} hm ON hm.id = ha.userId
    LEFT JOIN ${departments} hd ON hd.id = hm.departmentId
    LEFT JOIN ${departments} hp ON hp.id = hd.parentId
    WHERE ${link}
        AND (hm.departmentId = ${departmentId} OR hd.reportsToId = ${departmentId}
            OR (${isCritical} = 1 AND (hd.parentId = ${departmentId} OR hp.reportsToId = ${departmentId})))
)`

/** Whether the head of this department looks after the run in the outer query. */
export const headLooksAfterRunSql = (departmentId: SQLWrapper | string): SQL =>
    headLooksAfterSql({ people: checklistInstanceAssignees, link: sql`ha.instanceId = ${checklistInstances.id}`, isCritical: checklistInstances.isCritical }, departmentId)

/** The same for a checklist whose next run does not exist yet. */
export const headLooksAfterDefinitionSql = (departmentId: SQLWrapper | string): SQL =>
    headLooksAfterSql({ people: checklistDefinitionAssignees, link: sql`ha.definitionId = ${checklistDefinitions.id}`, isCritical: checklistDefinitions.isCritical }, departmentId)
