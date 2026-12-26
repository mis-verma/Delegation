import { and, eq, gte, inArray, isNull, or, sql } from "drizzle-orm"
import { scheduleJob } from "../utils/jobTracker.js"
import { db } from "../config/db.js"
import { checklistInstances, checklistInstanceImages, checklistInstanceItems } from "../db/schema/index.js"
import { parentNotDeletedExpr } from "../modules/checklistInstances/checklistInstance.service.js"
import { autoSubmit } from "../modules/checklistInstances/checklistInstanceActions.js"

/** Hours after a run's last answer or photo before it is handed in for whoever forgot. The submit reminder goes at one hour. */
export const AUTO_SUBMIT_HOURS = 2
const BATCH_SIZE = 200
const HOUR_MS = 3_600_000
const RECENT_DAYS = 3

// Cutoffs are computed here, not with NOW(), so they are written the same way the answer times were.
export const autoSubmitForgottenRuns = async (now: Date = new Date()) => {
    const answeredBefore = new Date(now.getTime() - AUTO_SUBMIT_HOURS * HOUR_MS)
    const recentFrom = new Date(now.getTime() - RECENT_DAYS * 24 * HOUR_MS)
    const rows = await db.select({ id: checklistInstances.id })
        .from(checklistInstances)
        .innerJoin(checklistInstanceItems, eq(checklistInstanceItems.instanceId, checklistInstances.id))
        .where(and(
            isNull(checklistInstances.deletedAt),
            inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"]),
            or(gte(checklistInstances.periodEnd, recentFrom), eq(checklistInstances.staysOpen, true)),
            parentNotDeletedExpr,
            // Photos can come after the answers: someone still adding them gets the same hours.
            sql`NOT EXISTS (
                SELECT 1 FROM ${checklistInstanceImages} img
                JOIN ${checklistInstanceItems} photoItem ON photoItem.id = img.checklistInstanceItemId
                WHERE photoItem.instanceId = ${checklistInstances.id}
                  AND img.createdAt > ${sql.param(answeredBefore, checklistInstanceImages.createdAt)}
            )`,
        ))
        .groupBy(checklistInstances.id)
        .having(sql`SUM(CASE WHEN ${checklistInstanceItems.isDone} THEN 1 ELSE 0 END) = COUNT(*)
            AND MAX(${checklistInstanceItems.completedAt}) <= ${sql.param(answeredBefore, checklistInstanceItems.completedAt)}`)
        .limit(BATCH_SIZE)
    if (rows.length === BATCH_SIZE) console.warn(`Checklist auto-submit: hit the ${BATCH_SIZE}-run batch cap, the rest go on the next sweep.`)

    let submitted = 0
    for (const { id } of rows) {
        try {
            if (await autoSubmit(id)) submitted += 1
        } catch (err) {
            console.error(`Checklist auto-submit failed for instance ${id}:`, err)
        }
    }
    return submitted
}

export const startChecklistAutoSubmit = () => {
    autoSubmitForgottenRuns().catch((err) => console.error("Initial checklist auto-submit sweep failed:", err))
    scheduleJob("checklist-auto-submit", "*/10 * * * *", 10, () => autoSubmitForgottenRuns())
}
