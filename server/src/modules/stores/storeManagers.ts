import { and, eq, isNotNull, ne } from "drizzle-orm"
import { db } from "../../config/db.js"
import { stores, users } from "../../db/schema/core.js"

/** The stores this person manages. */
export const managedStoreIdsOf = async (userId: string): Promise<string[]> =>
    (await db.select({ id: stores.id }).from(stores).where(eq(stores.managerId, userId))).map((s) => s.id)

/** The active manager of the store this person works at, unless that is the person. */
export const storeManagerIdsOf = async (userId: string): Promise<string[]> => {
    const [row] = await db.select({ managerId: stores.managerId }).from(users).innerJoin(stores, eq(stores.id, users.storeId)).where(eq(users.id, userId)).limit(1)
    if (!row?.managerId || row.managerId === userId) return []
    return (await db.select({ id: users.id }).from(users).where(and(eq(users.id, row.managerId), eq(users.isActive, true)))).map((u) => u.id)
}

/** Every active store manager with the store they manage. */
export const activeStoreManagers = () =>
    db.select({ id: users.id, role: users.role, departmentId: users.departmentId, storeId: stores.id }).from(stores)
        .innerJoin(users, eq(users.id, stores.managerId))
        .where(and(isNotNull(stores.managerId), eq(users.isActive, true), ne(users.role, "OWNER")))
