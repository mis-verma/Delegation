import { answerAsksPhoto, conditionalReasonPatch, stalePhotoPurposes } from "./booleanAnswerRules.js"
import { db } from "../../config/db.js"
import {
    checklistInstances,
    checklistInstanceAssignees,
    checklistInstanceReviewers,
    checklistInstanceItems,
    checklistInstanceImages,
    checklistInstanceItemSubmissions,

    users,

} from "../../db/schema/index.js"
import { missingPhotoQuestions, missingConditionalPhotoQuestions, VALUE_VALIDATORS_BY_ITEM_TYPE, type ItemValueInput } from "./checklistItemValidators.js"
import { eq, and, inArray, isNull, sql } from "drizzle-orm"
import { FAILED_PHOTO_SQL } from "../checklistInstanceImages/photoFailure.js"
import { AppError } from "../../utils/AppError.js"
import { notificationService } from "../notifications/notification.service.js"
import { ticketService } from "../tickets/ticket.service.js"
import { assertRunOpenForUser } from "./checklistMissedRun.js"
import { canWorkEndedRun, isRunEnded, runClosedMessage, runClosingMs } from "./checklistRunEnd.js"
import { auditService } from "../audit/audit.service.js"
import type { AccessTokenPayload } from "../../middleware/auth/auth.js"
import type { VerifyChecklistInstanceInput, RaiseChecklistTicketInput } from "./checklistInstance.validation.js"
import { emitChecklistEvent } from "../../sockets/checklistEvent.js"
import { assertCoordinatorRunReviewer } from "./checklistCoordinatorRun.js"
import { env } from "../../config/env.js"
import { stripSecretItemFields, sameStoredValue, getPopulatedInstanceById, assertInstanceOpen, assertInstanceEditable, canReopenItem, auditItemSnapshot, assertConditionalActionsSatisfied, applyConditionalSideEffects, deriveInstanceItemCompletion, syncVerificationStatus, assertNotOwnRun, assertCanVerify, countsAgainstCompliance, loadWaivable, dropChecklistSummaries } from "./checklistInstanceShared.js"
import { loadAuditItemScore } from "./auditScore.js"
import { approveOutcome, canSendBackAt, firstApprovalStage, stageAuthority, stageHeadIds, stageOf } from "./checklistApprovalStage.js"
import { assertCanFill, mayCompleteAsHead, runFillerIds } from "./checklistHeadAccess.js"
import { headDepartmentIdsOf } from "./checklistHeadDepartments.js"
import { isAdminOrPc, isDepartmentHeadRole } from "../../utils/roles.js"
import { revokeWindowOpen } from "./checklistRevokeWindow.js"

export const setItemDone = async (itemId: string, isDone: boolean, user: AccessTokenPayload, values: ItemValueInput = {}) => {
    const [item] = await db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.id, itemId)).limit(1)
    if (!item) throw AppError.notFound("Checklist item not found.")

    const [[instanceRow], assigneeLinkRows] = await Promise.all([
        db.select().from(checklistInstances).where(and(eq(checklistInstances.id, item.instanceId), isNull(checklistInstances.deletedAt))).limit(1),
        db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, item.instanceId)),
    ])
    if (!instanceRow) throw AppError.notFound("Checklist instance not found.")
    const assigneeIds = assigneeLinkRows.map((l) => l.userId)
    await assertCanFill(instanceRow, assigneeIds, user)
    const runOpenCheck = assertRunOpenForUser(instanceRow.id, user)
    runOpenCheck.catch(() => undefined)
    assertInstanceEditable(instanceRow, user)
    await runOpenCheck
    if (!isDone && item.isDone && !canWorkEndedRun(user)
        && isRunEnded({ ...instanceRow, totalItems: 1, doneItems: 0 }, Date.now(), env.CHECKLIST_TIMEZONE_OFFSET_MINUTES)
        && !(await mayCompleteAsHead(instanceRow, user))) {
        throw AppError.badRequest(runClosedMessage(runClosingMs(instanceRow, env.CHECKLIST_TIMEZONE_OFFSET_MINUTES), env.CHECKLIST_TIMEZONE_OFFSET_MINUTES))
    }

    // assertCanFill let them in, so whoever is here may also change their mind before submitting.
    const run = { verificationStatus: instanceRow.verificationStatus, assigneeIds: [...assigneeIds, ...(isDepartmentHeadRole(user.role) ? [user.sub] : [])] }
    if (!isDone && item.isDone && !canReopenItem(item, user, run)) {
        throw AppError.forbidden("This step is already done. Only an admin can reopen it.")
    }

    const photoOnly = item.sendBackPhotoOnly && isDone
    if (photoOnly && values.notApplicable === true) {
        throw AppError.badRequest("Only a new photo was asked for on this question. Add the photo, the answer stays as it is.")
    }
    if (photoOnly) values = { remarks: values.remarks }

    const { remarks: remarkInput, notApplicable, ...answerValues } = values
    const isRemarkOnly = remarkInput !== undefined
        && notApplicable === undefined
        && isDone === item.isDone
        && Object.values(answerValues).every((v) => v === undefined)
    if (isRemarkOnly) {
        const nextRemarks = remarkInput?.trim() ? remarkInput.trim() : null
        if (item.isNotApplicable && item.naCommentRequired && !nextRemarks) {
            throw AppError.badRequest("A not-applicable item needs a reason. Edit it instead of clearing it.")
        }
        await db.update(checklistInstanceItems).set({ remarks: nextRemarks, updatedAt: new Date() }).where(eq(checklistInstanceItems.id, itemId))
        const [saved] = await db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.id, itemId)).limit(1)
        if (!saved) throw AppError.notFound("Checklist item not found.")
        await auditService.record({
            entityType: "ChecklistInstanceItem",
            entityId: itemId,
            action: "UPDATE",
            actorId: user.sub,
            before: auditItemSnapshot(item),
            after: auditItemSnapshot(saved),
        })
        emitChecklistEvent("checklist-instance:updated", { storeId: instanceRow.storeId }, { instanceId: instanceRow.id })
        return stripSecretItemFields(saved)
    }

    const markingNotApplicable = isDone && notApplicable === true
    if (notApplicable === true && !isDone) {
        throw AppError.badRequest("Send isDone: true with notApplicable.")
    }

    if (isDone && item.itemType === "AUDIT") {
        if (!markingNotApplicable) {
            throw AppError.badRequest("Audit items can only be completed by submitting each person's check.")
        }
        const [alreadyChecked] = await db.select({ id: checklistInstanceItemSubmissions.id }).from(checklistInstanceItemSubmissions)
            .where(and(eq(checklistInstanceItemSubmissions.itemId, itemId), eq(checklistInstanceItemSubmissions.isDone, true)))
            .limit(1)
        if (alreadyChecked) {
            throw AppError.badRequest("Some people are already checked on this audit, so it can't be marked not applicable.")
        }
    }

    if (markingNotApplicable && !item.allowNotApplicable) {
        throw AppError.badRequest("Not applicable isn't allowed on this question.")
    }

    if (markingNotApplicable && item.naCommentRequired) {
        const reason = (remarkInput ?? item.remarks)?.trim()
        if (!reason) throw AppError.badRequest("Say why this step doesn't apply before marking it not applicable.")
    }

    if (isDone) assertInstanceOpen(instanceRow)

    const patch: Partial<typeof checklistInstanceItems.$inferInsert> = {}
    if (values.numericValue !== undefined) patch.numericValue = values.numericValue
    if (values.booleanAnswer !== undefined) patch.booleanAnswer = values.booleanAnswer
    if (values.textValue !== undefined) patch.textValue = values.textValue
    if (values.dateValue !== undefined) {
        const parsed = new Date(values.dateValue)
        if (Number.isNaN(parsed.getTime())) throw AppError.badRequest("That doesn't look like a valid date.")
        patch.dateValue = parsed
    }
    if (values.gpsLat !== undefined) patch.gpsLat = values.gpsLat
    if (values.gpsLng !== undefined) patch.gpsLng = values.gpsLng
    if (values.gpsAccuracy !== undefined) patch.gpsAccuracy = values.gpsAccuracy
    if (values.gpsLat !== undefined || values.gpsLng !== undefined) patch.gpsCapturedAt = new Date()
    if (values.signatureValue !== undefined) patch.signatureValue = values.signatureValue
    if (values.secondSignatureValue !== undefined) patch.secondSignatureValue = values.secondSignatureValue
    if (values.conditionalReasonValue !== undefined) patch.conditionalReasonValue = values.conditionalReasonValue
    const reasonReset = conditionalReasonPatch(item, values)
    if (reasonReset !== undefined) patch.conditionalReasonValue = reasonReset
    const stalePhotos = isDone ? stalePhotoPurposes(item, values) : []
    if (remarkInput !== undefined) patch.remarks = remarkInput?.trim() ? remarkInput.trim() : null
    patch.isNotApplicable = markingNotApplicable
    if (isDone) {
        patch.sendBackNote = null
        patch.sendBackPhotoOnly = false
    }

    const mergedItem = { ...item, ...patch }

    if (stalePhotos.length) {
        await db.delete(checklistInstanceImages).where(and(eq(checklistInstanceImages.checklistInstanceItemId, itemId), inArray(checklistInstanceImages.purpose, stalePhotos), sql`NOT ${FAILED_PHOTO_SQL("ChecklistInstanceImage")}`))
    }

    if (isDone && !markingNotApplicable) {
        // A mandatory photo no longer has to arrive with the answer. Someone can walk the floor
        // answering, then come back to the camera. Submit still refuses the run until every
        // required photo is there, so nothing is let through, only reordered.
        if (!photoOnly) {
            VALUE_VALIDATORS_BY_ITEM_TYPE[item.itemType]?.(mergedItem, values)
            // An audit asks for no reason: a wrong answer simply loses its marks.
            if (instanceRow.scoringMode !== "POINTS") assertConditionalActionsSatisfied(mergedItem, values)
        }
    }

    const completion = deriveInstanceItemCompletion(isDone, isDone ? user.sub : null)
    const written = await db.transaction(async (tx) => {
        const [fresh] = await tx.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.id, itemId)).limit(1).for("update")
        if (!fresh) throw AppError.notFound("Checklist item not found.")

        const alreadyThere = fresh.isDone === isDone
            && (!isDone || fresh.isNotApplicable === markingNotApplicable)
            && Object.entries(patch).every(([key, value]) => key === "sendBackNote" || key === "sendBackPhotoOnly" || sameStoredValue((fresh as Record<string, unknown>)[key], value))
        if (alreadyThere) return { fresh, changed: false }

        if (!isDone && fresh.isDone && !canReopenItem(fresh, user, run)) {
            throw AppError.forbidden("This step is already done. Only an admin can reopen it.")
        }

        await tx.update(checklistInstanceItems).set({
            ...patch,
            isDone,
            completedAt: completion.completedAt,
            completedBy: completion.completedBy,
            updatedAt: new Date(),
        }).where(eq(checklistInstanceItems.id, itemId))
        return { fresh, changed: true }
    })
    if (!written.changed) return stripSecretItemFields(written.fresh)

    let updatedItem = { ...mergedItem, isDone, completedAt: completion.completedAt, completedBy: completion.completedBy }

    if (isDone && !markingNotApplicable && !photoOnly) {
        updatedItem = await applyConditionalSideEffects(updatedItem, instanceRow, user, values, item.booleanAnswer)
    }

    await syncVerificationStatus(instanceRow.id)

    const [finalItem] = await db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.id, itemId)).limit(1)
    if (!finalItem) throw AppError.notFound("Checklist item not found.")

    await Promise.all([
        auditService.record({
            entityType: "ChecklistInstanceItem",
            entityId: itemId,
            action: isDone ? (item.isDone ? "UPDATE" : "COMPLETE") : "REOPEN",
            actorId: user.sub,
            before: auditItemSnapshot(item),
            after: auditItemSnapshot(finalItem),
        }),
        dropChecklistSummaries(assigneeIds),
    ])
    emitChecklistEvent("checklist-instance:updated", { storeId: instanceRow.storeId }, { instanceId: instanceRow.id })
    return stripSecretItemFields(finalItem)
}

const commitSubmission = async (instance: typeof checklistInstances.$inferSelect, assigneeIds: string[], actorId: string, auto = false): Promise<boolean> => {
    const now = new Date()
    const assigneeDepartmentIds = await headDepartmentIdsOf(instance, assigneeIds)
    const fillerIds = await runFillerIds({ ...instance, submittedBy: actorId }, assigneeIds)
    // An audit is only about its marks: handing it in finishes it, and nobody approves it.
    const isAudit = instance.scoringMode === "POINTS"
    const verificationStatus = isAudit ? "APPROVED" as const : "PENDING_APPROVAL" as const
    const stage = isAudit ? null : instance.hodApprovedAt ? "PC" : await firstApprovalStage(instance.id, fillerIds, assigneeDepartmentIds)
    const [submitted] = await db.update(checklistInstances)
        .set({
            verificationStatus, submittedAt: now, submittedBy: actorId, verificationNote: null,
            ...(isAudit ? { verifiedBy: null, verifiedAt: null } : {}),
            approvalStage: stage, approvalReminderSentAt: null, approvalEscalatedAt: null, updatedAt: now,
        })
        .where(and(eq(checklistInstances.id, instance.id), inArray(checklistInstances.verificationStatus, ["NOT_SUBMITTED", "REJECTED"])))
    if (submitted.affectedRows === 0) return false

    if (!isAudit) {
        const target = { _id: instance.id, title: instance.title, storeId: instance.storeId, assigneeIds }
        const notify = stage === "HOD"
            ? stageHeadIds(fillerIds, assigneeDepartmentIds).then((headIds) => notificationService.notifyChecklistAwaitingHead(target, headIds))
            : notificationService.notifyChecklistPendingVerification(target)
        notify.catch((err) => console.error("Failed to notify the approver of a submitted checklist:", err))
    }
    await auditService.record({
        entityType: "ChecklistInstance", entityId: instance.id, action: "SUBMIT", actorId,
        before: { verificationStatus: instance.verificationStatus },
        after: { verificationStatus, submittedAt: now, approvalStage: stage, ...(auto ? { autoSubmitted: true } : {}), ...(assigneeIds.includes(actorId) ? {} : { onBehalf: true }) },
    })
    await dropChecklistSummaries(assigneeIds)
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: instance.id })
    return true
}

const assertNoPhotosOwed = (questions: string[]) => {
    const owed = [...new Set(questions)]
    if (owed.length === 0) return
    const rest = owed.length - 3
    throw AppError.badRequest(
        owed.length === 1
            ? `"${owed[0]}" still needs its photo. Add it, then submit.`
            : `${owed.length} questions still need their photos: ${owed.slice(0, 3).join(", ")}${rest > 0 ? ` and ${rest} more` : ""}. Add them, then submit.`,
    )
}

export const submit = async (id: string, user: AccessTokenPayload) => {
    const [instance] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    const assigneeLinks = await db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id))
    const assigneeIds = assigneeLinks.map((l) => l.userId)
    await assertCanFill(instance, assigneeIds, user)
    if (user.role === "PC" && !assigneeIds.includes(user.sub)) {
        throw AppError.forbidden("Only the people filling this checklist can submit it.")
    }

    await assertRunOpenForUser(id, user)
    if (instance.verificationStatus !== "NOT_SUBMITTED" && instance.verificationStatus !== "REJECTED") {
        throw AppError.badRequest(instance.verificationStatus === "APPROVED" ? "This checklist is already approved." : "This checklist has already been submitted.")
    }
    const items = await db.select({ isDone: checklistInstanceItems.isDone }).from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, id))
    const open = items.filter((i) => !i.isDone).length
    if (!items.length || open > 0) {
        throw AppError.badRequest(open === 1 ? "1 question is still open. Finish it, then submit." : `${open} questions are still open. Finish them, then submit.`)
    }

    const [missingPhotos, missingConditionalPhotos] = await Promise.all([
        missingPhotoQuestions(id),
        missingConditionalPhotoQuestions(id),
    ])
    assertNoPhotosOwed([...missingPhotos, ...missingConditionalPhotos])

    const committed = await commitSubmission(instance, assigneeIds, user.sub)
    if (!committed) throw AppError.conflict("This checklist was just submitted. Refresh to see where it stands.")
    return getPopulatedInstanceById(id)
}

/**
 * Submits a fully answered run nobody handed in, on behalf of whoever gave its last answer. Same rules as a person
 * submitting: every question done, no photos owed, and the run open to them. Returns false when any rule says no.
 */
export const autoSubmit = async (id: string): Promise<boolean> => {
    const [instance] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1)
    if (!instance || (instance.verificationStatus !== "NOT_SUBMITTED" && instance.verificationStatus !== "REJECTED")) return false
    const items = await db.select({ isDone: checklistInstanceItems.isDone, completedAt: checklistInstanceItems.completedAt, completedBy: checklistInstanceItems.completedBy })
        .from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, id))
    if (!items.length || items.some((i) => !i.isDone)) return false
    const [missingPhotos, missingConditionalPhotos] = await Promise.all([missingPhotoQuestions(id), missingConditionalPhotoQuestions(id)])
    if (missingPhotos.length || missingConditionalPhotos.length) return false

    const assigneeIds = (await db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees)
        .where(eq(checklistInstanceAssignees.instanceId, id))).map((l) => l.userId)
    const fillerIds = await runFillerIds(instance, assigneeIds)
    const lastAnswerer = [...items]
        .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0))
        .map((i) => i.completedBy)
        .find((userId): userId is string => !!userId && fillerIds.includes(userId))
    const actorId = lastAnswerer ?? assigneeIds[0]
    if (!actorId) return false
    const [actor] = await db.select({ role: users.role, departmentId: users.departmentId }).from(users).where(eq(users.id, actorId)).limit(1)
    if (!actor) return false
    try {
        await assertRunOpenForUser(id, { ...actor, sub: actorId })
    } catch (err) {
        if (err instanceof AppError) return false
        throw err
    }
    return commitSubmission(instance, assigneeIds, actorId, true)
}

/** An audit that finished when it was handed in, so nobody has approved it. */
const isFinishedOnMarks = (run: { scoringMode: string; verificationStatus: string; verifiedAt: Date | null }) =>
    run.scoringMode === "POINTS" && run.verificationStatus === "APPROVED" && !run.verifiedAt

const RESET_ITEM_VALUES = {
    booleanAnswer: null, textValue: null, numericValue: null, dateValue: null,
    gpsLat: null, gpsLng: null, gpsAccuracy: null, gpsCapturedAt: null,
    signatureValue: null, secondSignatureValue: null, conditionalReasonValue: null,
} as const

export const revokeSubmission = async (id: string, input: { itemId?: string; note?: string; keepAnswers?: boolean }, user: AccessTokenPayload) => {
    const [instance] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    const assigneeLinks = await db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id))
    const assigneeIds = assigneeLinks.map((l) => l.userId)
    await assertCanFill(instance, assigneeIds, user)

    const isAdmin = user.role === "ADMIN"
    const isSelf = instance.submittedBy === user.sub
    const note = input.note?.trim() ?? ""
    if (!isSelf && !note) throw AppError.badRequest("Say why you are revoking this checklist.")
    const keepAnswers = input.keepAnswers === true
    if (keepAnswers && (!isSelf || input.itemId)) throw AppError.badRequest("Only the person who submitted it can take it back to change answers.")
    const revocable = isSelf && !isFinishedOnMarks(instance) ? ["PENDING_APPROVAL"] : ["PENDING_APPROVAL", "APPROVED"]
    if (!revocable.includes(instance.verificationStatus)) {
        throw AppError.badRequest(instance.verificationStatus === "APPROVED" ? "This checklist is already approved, so it can't be taken back." : "This checklist isn't waiting for approval.")
    }
    if (!isSelf && !isAdmin) {
        throw AppError.forbidden("Only the person who submitted this checklist can take it back.")
    }
    if (isSelf && !revokeWindowOpen(instance.submittedAt)) {
        throw AppError.badRequest("The time to check it over yourself is up. Ask an admin, PC, or your department head to send it back if it still needs fixing.")
    }
    await assertRunOpenForUser(id, user)

    const items = await db.select().from(checklistInstanceItems).where(eq(checklistInstanceItems.instanceId, id))
    const targets = keepAnswers ? [] : input.itemId ? items.filter((i) => i.id === input.itemId) : items
    if (input.itemId && targets.length === 0) throw AppError.badRequest("That question isn't on this checklist.")
    const targetIds = targets.map((i) => i.id)
    const auditIds = targets.filter((i) => i.itemType === "AUDIT").map((i) => i.id)
    const now = new Date()

    await db.transaction(async (tx) => {
        const [claimed] = await tx.update(checklistInstances).set({
            verificationStatus: "NOT_SUBMITTED", submittedAt: null, submittedBy: null,
            verifiedBy: null, verifiedAt: null, verificationNote: isSelf ? null : note,
            approvalStage: null, hodApprovedBy: null, hodApprovedAt: null,
            approvalReminderSentAt: null, approvalEscalatedAt: null, updatedAt: now,
        }).where(and(eq(checklistInstances.id, id), inArray(checklistInstances.verificationStatus, revocable as ("PENDING_APPROVAL" | "APPROVED")[])))
        if (claimed.affectedRows === 0) throw AppError.conflict("Someone already decided on this checklist. Refresh to see where it stands.")
        if (targetIds.length) {
            await tx.update(checklistInstanceItems).set(
                input.itemId
                    ? { isDone: false, isNotApplicable: false, completedAt: null, completedBy: null, updatedAt: now }
                    : { ...RESET_ITEM_VALUES, remarks: null, isDone: false, isNotApplicable: false, completedAt: null, completedBy: null, updatedAt: now },
            ).where(inArray(checklistInstanceItems.id, targetIds))
        }
        if (auditIds.length) {
            await tx.update(checklistInstanceItemSubmissions).set({ isDone: false, isNotApplicable: false, completedAt: null, updatedAt: now })
                .where(inArray(checklistInstanceItemSubmissions.itemId, auditIds))
        }
    })

    await auditService.record({
        entityType: "ChecklistInstance", entityId: id, action: keepAnswers ? "REOPEN_TO_EDIT" : input.itemId ? "RECORRECT" : "REVOKE", actorId: user.sub,
        before: { verificationStatus: instance.verificationStatus, submittedAt: instance.submittedAt },
        after: { verificationStatus: "NOT_SUBMITTED", itemIds: keepAnswers ? [] : input.itemId ? [input.itemId] : "all", ...(!isSelf ? { note } : {}) },
    })
    if (!isSelf) {
        notificationService
            .notifyChecklistVerificationResult({ _id: instance.id, title: instance.title, assigneeIds }, "REJECT", note)
            .catch((err) => console.error("Failed to notify checklist revoke:", err))
    }
    await dropChecklistSummaries(assigneeIds)
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    return getPopulatedInstanceById(id)
}

export const sendBack = async (id: string, input: { itemIds: string[]; note: string; fixByHours?: number; photoOnlyItemIds?: string[] }, user: AccessTokenPayload) => {
    const [instance] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    const adminReopen = user.role === "ADMIN" && instance.verificationStatus === "APPROVED"
    if (instance.verificationStatus !== "PENDING_APPROVAL" && !adminReopen) {
        throw AppError.badRequest("Only a checklist that's waiting for approval can have questions sent back.")
    }

    const assigneeLinks = await db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id))
    const assigneeDepartmentIds = await headDepartmentIdsOf(instance, assigneeLinks.map((l) => l.userId))
    const reviewerLinks = await db.select({ userId: checklistInstanceReviewers.userId }).from(checklistInstanceReviewers).where(eq(checklistInstanceReviewers.instanceId, id))
    await assertCanVerify(assigneeDepartmentIds, reviewerLinks.map((l) => l.userId), user)
    const fillerIds = await runFillerIds(instance, assigneeLinks.map((l) => l.userId))
    assertNotOwnRun(fillerIds, user)
    await assertCoordinatorRunReviewer(id, user)
    const stage = stageOf(instance)
    if (!adminReopen && !canSendBackAt(stage, await stageAuthority(user, assigneeDepartmentIds, reviewerLinks.map((l) => l.userId)))) {
        throw AppError.forbidden("The department head already approved this. Only PC or an admin can send it back now.")
    }

    const wanted = [...new Set(input.itemIds)]
    const items = await db.select().from(checklistInstanceItems)
        .where(and(eq(checklistInstanceItems.instanceId, id), inArray(checklistInstanceItems.id, wanted)))
    if (items.length !== wanted.length) throw AppError.badRequest("Some of those questions aren't on this checklist.")

    const photoOnlyIds = [...new Set(input.photoOnlyItemIds ?? [])].filter((itemId) => wanted.includes(itemId))
    if (photoOnlyIds.length) {
        const photoCounts = await db.select({ itemId: checklistInstanceImages.checklistInstanceItemId, count: sql<number>`COUNT(*)` })
            .from(checklistInstanceImages)
            .where(and(inArray(checklistInstanceImages.checklistInstanceItemId, photoOnlyIds), eq(checklistInstanceImages.purpose, "GENERAL")))
            .groupBy(checklistInstanceImages.checklistInstanceItemId)
        const withPhotos = new Set(photoCounts.filter((r) => Number(r.count) > 0).map((r) => r.itemId))
        const notPhotoQuestion = items.find((i) => photoOnlyIds.includes(i.id) && (i.itemType === "AUDIT" || (i.requiredImageCount <= 0 && !withPhotos.has(i.id))))
        if (notPhotoQuestion) throw AppError.badRequest(`"${notPhotoQuestion.label}" has no photo to retake. Send it back as a normal question instead.`)
    }

    const now = new Date()
    const note = input.note.trim()
    await db.transaction(async (tx) => {
        const [claimed] = await tx.update(checklistInstances).set({ updatedAt: now })
            .where(and(eq(checklistInstances.id, id), eq(checklistInstances.verificationStatus, adminReopen ? "APPROVED" : "PENDING_APPROVAL")))
        if (claimed.affectedRows === 0) throw AppError.conflict("Someone already decided on this checklist. Refresh to see where it stands.")
        await tx.update(checklistInstanceItems).set({
            sendBackCount: sql`${checklistInstanceItems.sendBackCount} + 1`,
            sentBackFrom: sql`COALESCE(${checklistInstanceItems.completedBy}, ${checklistInstanceItems.sentBackFrom})`,
        }).where(inArray(checklistInstanceItems.id, wanted))
        await tx.update(checklistInstanceItems).set({
            isDone: false, isNotApplicable: false, completedAt: null, completedBy: null, sendBackNote: note, sendBackPhotoOnly: false, updatedAt: now,
        }).where(inArray(checklistInstanceItems.id, wanted))
        if (photoOnlyIds.length) {
            await tx.update(checklistInstanceItems).set({ sendBackPhotoOnly: true }).where(inArray(checklistInstanceItems.id, photoOnlyIds))
            await tx.update(checklistInstanceImages).set({ reviewStatus: "REJECTED", reviewReason: "OTHER", reviewedBy: user.sub, reviewedAt: now })
                .where(and(
                    inArray(checklistInstanceImages.checklistInstanceItemId, photoOnlyIds),
                    eq(checklistInstanceImages.purpose, "GENERAL"),
                    sql`${checklistInstanceImages.reviewStatus} <> 'REJECTED'`,
                ))
        }
        const auditItemIds = items.filter((i) => i.itemType === "AUDIT").map((i) => i.id)
        if (auditItemIds.length) {
            await tx.update(checklistInstanceItemSubmissions).set({ isDone: false, isNotApplicable: false, completedAt: null, updatedAt: now })
                .where(inArray(checklistInstanceItemSubmissions.itemId, auditItemIds))
        }
        await tx.update(checklistInstances).set({
            verificationStatus: "REJECTED",
            verificationNote: note,
            approvalStage: null,
            ...(stage === "HOD" && !adminReopen ? { hodApprovedBy: null, hodApprovedAt: null } : {}),
            ...(adminReopen ? { verifiedBy: null, verifiedAt: null } : {}),
            approvalReminderSentAt: null,
            approvalEscalatedAt: null,
            submitReminderSentAt: null,
            rejectionCount: sql`${checklistInstances.rejectionCount} + 1`,
            sentBackAt: now,
            sentBackFixBy: input.fixByHours ? new Date(now.getTime() + input.fixByHours * 3_600_000) : null,
            updatedAt: now,
        }).where(eq(checklistInstances.id, id))
    })

    const labels = items.map((i) => i.label).join(", ")
    notificationService
        .notifyChecklistVerificationResult({ _id: instance.id, title: instance.title, assigneeIds: fillerIds }, "REJECT", `${labels}: ${note}`)
        .catch((err) => console.error("Failed to notify checklist send-back:", err))
    await auditService.record({
        entityType: "ChecklistInstance", entityId: id, action: "SEND_BACK", actorId: user.sub,
        before: { verificationStatus: instance.verificationStatus },
        after: { verificationStatus: "REJECTED", sentBackItemIds: wanted, photoOnlyItemIds: photoOnlyIds, note },
    })
    await dropChecklistSummaries(assigneeLinks.map((l) => l.userId))
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    return getPopulatedInstanceById(id)
}

export const raiseTicket = async (id: string, itemId: string, input: RaiseChecklistTicketInput, user: AccessTokenPayload) => {
    const [instance] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    if (instance.verificationStatus !== "PENDING_APPROVAL") {
        throw AppError.badRequest("A ticket can be raised only while the checklist is waiting for approval.")
    }

    const assigneeLinks = await db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id))
    const assigneeIds = assigneeLinks.map((l) => l.userId)
    const assigneeDepartmentIds = await headDepartmentIdsOf(instance, assigneeIds)
    const reviewerLinks = await db.select({ userId: checklistInstanceReviewers.userId }).from(checklistInstanceReviewers).where(eq(checklistInstanceReviewers.instanceId, id))
    await assertCanVerify(assigneeDepartmentIds, reviewerLinks.map((l) => l.userId), user)
    const fillerIds = await runFillerIds(instance, assigneeLinks.map((l) => l.userId))
    assertNotOwnRun(fillerIds, user)
    await assertCoordinatorRunReviewer(id, user)

    const [item] = await db.select().from(checklistInstanceItems)
        .where(and(eq(checklistInstanceItems.id, itemId), eq(checklistInstanceItems.instanceId, id))).limit(1)
    if (!item) throw AppError.notFound("That question isn't on this checklist.")
    if (item.reviewTicketId) throw AppError.conflict("A ticket was already raised for this question.")

    const personId = item.completedBy ?? item.sentBackFrom ?? (assigneeIds.length === 1 ? assigneeIds[0] : null)
    if (!personId) throw AppError.badRequest("Nobody is recorded as answering this question, so there is no one to send the ticket to.")
    if (personId === user.sub) throw AppError.badRequest("You answered this question yourself, so you can't raise a ticket on it.")
    const [person] = await db.select({ isActive: users.isActive, departmentId: users.departmentId }).from(users).where(eq(users.id, personId)).limit(1)
    if (!person?.isActive) throw AppError.badRequest("The person who answered this question is no longer active.")

    const note = input.note.trim()
    const ticket = await ticketService.create({
        title: `Checklist: ${item.label}`.slice(0, 191),
        description: `${note}\n\nRaised during review of the checklist "${instance.title}". Question: ${item.label}`,
        priority: input.priority ?? "MEDIUM",
        assignmentMode: "MANUAL",
        assigneeId: personId,
        storeId: instance.storeId,
        departmentId: person.departmentId ?? undefined,
        tatHours: input.tatHours,
    }, user, {
        skipHeadGate: true,
        inTransaction: async (tx, ticketId) => {
            const [linked] = await tx.update(checklistInstanceItems).set({
                reviewTicketId: ticketId,
                sendBackCount: sql`${checklistInstanceItems.sendBackCount} + 1`,
                sentBackFrom: sql`COALESCE(${checklistInstanceItems.completedBy}, ${checklistInstanceItems.sentBackFrom})`,
                updatedAt: new Date(),
            }).where(and(eq(checklistInstanceItems.id, itemId), isNull(checklistInstanceItems.reviewTicketId)))
            if (linked.affectedRows === 0) throw AppError.conflict("A ticket was already raised for this question.")
        },
    })
    if (!ticket) throw AppError.badRequest("The ticket could not be created. Try again.")

    await auditService.record({
        entityType: "ChecklistInstance", entityId: id, action: "RAISE_TICKET", actorId: user.sub,
        before: { itemId, reviewTicketId: null },
        after: { itemId, question: item.label, reviewTicketId: ticket.id, assigneeId: personId, tatHours: input.tatHours, note },
    })
    await dropChecklistSummaries(assigneeIds)
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    return getPopulatedInstanceById(id)
}

export const waiveItem = async (id: string, itemId: string, input: { reason: string }, user: AccessTokenPayload) => {
    const { instance, item } = await loadWaivable(id, itemId, user)
    if (item.waivedAt) throw AppError.badRequest("This question is already waived.")
    const auditScore = item.itemType === "AUDIT" ? await loadAuditItemScore(item.id) : null
    if (!countsAgainstCompliance(item, auditScore)) throw AppError.badRequest("This question does not count against compliance, so there is nothing to waive.")
    const reason = input.reason.trim()
    await db.update(checklistInstanceItems).set({ waivedAt: new Date(), waivedBy: user.sub, waiveReason: reason, updatedAt: new Date() }).where(eq(checklistInstanceItems.id, itemId))
    await auditService.record({
        entityType: "ChecklistInstance", entityId: id, action: "WAIVE", actorId: user.sub,
        before: { itemId, waived: false },
        after: { itemId, question: item.label, waived: true, reason },
    })
    await dropChecklistSummaries(instance.assigneeIds)
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    return getPopulatedInstanceById(id)
}

export const unwaiveItem = async (id: string, itemId: string, user: AccessTokenPayload) => {
    const { instance, item } = await loadWaivable(id, itemId, user)
    if (!item.waivedAt) throw AppError.badRequest("This question is not waived.")
    const closedByWaive = !!item.completedBy && item.completedBy === item.waivedBy
    if (closedByWaive && instance.verificationStatus === "APPROVED") {
        throw AppError.badRequest("This question was closed with Complete all on an approved checklist. Reopen the approval first.")
    }
    const reopen = closedByWaive ? { isDone: false, completedAt: null, completedBy: null } : {}
    await db.update(checklistInstanceItems).set({ waivedAt: null, waivedBy: null, waiveReason: null, ...reopen, updatedAt: new Date() }).where(eq(checklistInstanceItems.id, itemId))
    if (closedByWaive) await syncVerificationStatus(id)
    await auditService.record({
        entityType: "ChecklistInstance", entityId: id, action: "UNWAIVE", actorId: user.sub,
        before: { itemId, waived: true, reason: item.waiveReason },
        after: { itemId, question: item.label, waived: false, reopened: closedByWaive },
    })
    await dropChecklistSummaries(instance.assigneeIds)
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    return getPopulatedInstanceById(id)
}

type FillableItem = {
    id: string
    itemType: string
    acceptableAnswers: string[] | null
    acceptableMin: number | null
    acceptableMax: number | null
    requiredImageCount: number
}

/**
 * The answer that scores as good for this question, matching the rules the reports score on. Null
 * means the question carries no good-answer rule, so it is simply marked done and scores neither way.
 */
const goodAnswerPatch = (item: FillableItem): Partial<typeof checklistInstanceItems.$inferInsert> | null => {
    const accepted = item.acceptableAnswers ?? []
    if (item.itemType === "YES_NO" || item.itemType === "PASS_FAIL") {
        const answer = accepted.find((value) => value === "YES" || value === "NO")
        return answer ? { booleanAnswer: answer as "YES" | "NO" } : null
    }
    if (item.itemType === "MULTIPLE_CHOICE" || item.itemType === "DROPDOWN") {
        return accepted[0] ? { textValue: accepted[0] } : null
    }
    if (item.itemType === "NUMBER_ENTRY" || item.itemType === "RATING") {
        const { acceptableMin: min, acceptableMax: max } = item
        if (min == null && max == null) return null
        return { numericValue: min != null ? min : max! }
    }
    return null
}

export const completeAll = async (id: string, input: { reason: string }, user: AccessTokenPayload) => {
    const [[instance], assigneeLinks, reviewerLinks, [actor]] = await Promise.all([
        db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1),
        db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id)),
        db.select({ userId: checklistInstanceReviewers.userId }).from(checklistInstanceReviewers).where(eq(checklistInstanceReviewers.instanceId, id)),
        db.select({ canCompleteAll: users.canCompleteAll }).from(users).where(eq(users.id, user.sub)).limit(1),
    ])
    if (!instance) throw AppError.notFound("Checklist instance not found")
    const assigneeIds = assigneeLinks.map((l) => l.userId)

    // Two ways in: a reviewer closing out someone else's open questions (needs review authority), or the
    // person filling it closing their own remaining questions right at submit time (needs none of that,
    // but only works before it's gone to approval).
    const isSelfService = assigneeIds.includes(user.sub)
    if (isSelfService) {
        if (!isAdminOrPc(user.role)) throw AppError.forbidden("Only an Admin or a PC can close their own remaining questions this way.")
        if (instance.verificationStatus !== "NOT_SUBMITTED" && instance.verificationStatus !== "REJECTED") {
            throw AppError.badRequest(instance.verificationStatus === "APPROVED" ? "This checklist is already approved." : "This checklist has already been submitted.")
        }
        await assertRunOpenForUser(id, user)
    } else {
        if (!isAdminOrPc(user.role)) {
            if (!actor?.canCompleteAll) throw AppError.forbidden("Only an Admin, a PC or someone given Complete all can close every question at once.")
            await assertCanVerify(await headDepartmentIdsOf(instance, assigneeIds), reviewerLinks.map((l) => l.userId), user)
        }
        await assertCoordinatorRunReviewer(id, user)
        if (instance.verificationStatus === "APPROVED") throw AppError.badRequest("This checklist is already approved.")
    }
    assertInstanceOpen(instance)
    // Closing the open questions also hands the run in, so the ones already answered must have their photos.
    if (instance.verificationStatus !== "PENDING_APPROVAL") assertNoPhotosOwed(await missingConditionalPhotoQuestions(id))

    const now = new Date()
    const reason = input.reason.trim()
    const { closedIds, filledIds } = await db.transaction(async (tx) => {
        const open = await tx.select({
            id: checklistInstanceItems.id,
            itemType: checklistInstanceItems.itemType,
            acceptableAnswers: checklistInstanceItems.acceptableAnswers,
            acceptableMin: checklistInstanceItems.acceptableMin,
            acceptableMax: checklistInstanceItems.acceptableMax,
            requiredImageCount: checklistInstanceItems.requiredImageCount,
            yesActions: checklistInstanceItems.yesActions,
            noActions: checklistInstanceItems.noActions,
        }).from(checklistInstanceItems)
            .where(and(eq(checklistInstanceItems.instanceId, id), eq(checklistInstanceItems.isDone, false)))
            .for("update")
        if (!open.length) return { closedIds: [] as string[], filledIds: [] as string[] }
        const ids = open.map((row) => row.id)
        const done = { isDone: true, isNotApplicable: false, completedAt: now, completedBy: user.sub, sendBackNote: null, sendBackPhotoOnly: false, updatedAt: now }

        if (!isSelfService) {
            await tx.update(checklistInstanceItems)
                .set({ ...done, waivedAt: now, waivedBy: user.sub, waiveReason: reason })
                .where(inArray(checklistInstanceItems.id, ids))
            return { closedIds: ids, filledIds: [] as string[] }
        }

        // Photo proof can't be invented, so a question still short of its photos is waived. Everything
        // else is answered the way the checklist says is good, so it counts towards compliance.
        const photoRows = await tx.select({ itemId: checklistInstanceImages.checklistInstanceItemId, taken: sql<number>`count(*)` })
            .from(checklistInstanceImages)
            .where(and(inArray(checklistInstanceImages.checklistInstanceItemId, ids), eq(checklistInstanceImages.purpose, "GENERAL")))
            .groupBy(checklistInstanceImages.checklistInstanceItemId)
        const photosOf = new Map(photoRows.map((row) => [row.itemId, Number(row.taken)]))

        const waived: string[] = []
        const batches = new Map<string, { patch: Partial<typeof checklistInstanceItems.$inferInsert>; ids: string[] }>()
        for (const item of open) {
            const patch = goodAnswerPatch(item) ?? {}
            const shortOfPhotos = item.requiredImageCount > 0 && (photosOf.get(item.id) ?? 0) < item.requiredImageCount
            if (shortOfPhotos || (patch.booleanAnswer && answerAsksPhoto(item, patch.booleanAnswer))) {
                waived.push(item.id)
                continue
            }
            const key = JSON.stringify(patch)
            const batch = batches.get(key)
            if (batch) batch.ids.push(item.id)
            else batches.set(key, { patch, ids: [item.id] })
        }

        if (waived.length) {
            await tx.update(checklistInstanceItems)
                .set({ ...done, waivedAt: now, waivedBy: user.sub, waiveReason: reason })
                .where(inArray(checklistInstanceItems.id, waived))
        }
        for (const { patch, ids: batchIds } of batches.values()) {
            await tx.update(checklistInstanceItems)
                .set({ ...done, ...patch, waivedAt: null, waivedBy: null, waiveReason: null })
                .where(inArray(checklistInstanceItems.id, batchIds))
        }
        return { closedIds: ids, filledIds: ids.filter((itemId) => !waived.includes(itemId)) }
    })
    if (!closedIds.length) throw AppError.badRequest("Every question on this checklist is already done.")

    await syncVerificationStatus(id)
    await auditService.record({
        entityType: "ChecklistInstance", entityId: id, action: "COMPLETE_ALL", actorId: user.sub,
        before: { openItems: closedIds.length, verificationStatus: instance.verificationStatus },
        after: {
            closedItemIds: closedIds,
            reason,
            ...(isSelfService ? { selfService: true, filledWithGoodAnswer: filledIds, waivedForMissingPhotos: closedIds.filter((itemId) => !filledIds.includes(itemId)) } : {}),
        },
    })
    if (instance.verificationStatus === "NOT_SUBMITTED" || instance.verificationStatus === "REJECTED") {
        await commitSubmission(instance, assigneeIds, user.sub)
    } else {
        await dropChecklistSummaries(assigneeIds)
        emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    }
    return getPopulatedInstanceById(id)
}

/**
 * Writes the reviewer's per-question notes. Each update is scoped to the instance as well as the
 * item, so a remark aimed at another run's question matches nothing and changes nothing.
 */
const saveItemRemarks = async (instanceId: string, itemRemarks: VerifyChecklistInstanceInput["itemRemarks"]) => {
    const written = (itemRemarks ?? []).filter((r) => r.remark.length > 0)
    if (written.length === 0) return
    await db.transaction(async (tx) => {
        for (const { itemId, remark } of written) {
            await tx.update(checklistInstanceItems)
                .set({ reviewRemark: remark, updatedAt: new Date() })
                .where(and(eq(checklistInstanceItems.id, itemId), eq(checklistInstanceItems.instanceId, instanceId)))
        }
    })
}

export const verify = async (id: string, input: VerifyChecklistInstanceInput, user: AccessTokenPayload) => {
    const [instance] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1)
    if (!instance) throw AppError.notFound("Checklist instance not found")

    if (instance.verificationStatus !== "PENDING_APPROVAL") {
        throw AppError.badRequest("This checklist isn't pending approval.")
    }

    const assigneeLinks = await db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id))
    const assigneeDepartmentIds = await headDepartmentIdsOf(instance, assigneeLinks.map((l) => l.userId))
    const reviewerLinks = await db.select({ userId: checklistInstanceReviewers.userId }).from(checklistInstanceReviewers).where(eq(checklistInstanceReviewers.instanceId, id))
    await assertCanVerify(assigneeDepartmentIds, reviewerLinks.map((l) => l.userId), user)
    const fillerIds = await runFillerIds(instance, assigneeLinks.map((l) => l.userId))
    assertNotOwnRun(fillerIds, user)
    await assertCoordinatorRunReviewer(id, user)

    const now = new Date()
    let afterRow: typeof instance
    const stage = stageOf(instance)
    const stageMatches = instance.approvalStage ? eq(checklistInstances.approvalStage, instance.approvalStage) : isNull(checklistInstances.approvalStage)
    const authority = await stageAuthority(user, assigneeDepartmentIds, reviewerLinks.map((l) => l.userId))
    const outcome = input.action === "APPROVE" ? approveOutcome(stage, authority) : canSendBackAt(stage, authority) ? "FINAL" : "FORBIDDEN"
    if (outcome === "FORBIDDEN") {
        throw AppError.forbidden(stage === "PC" ? "The department head already approved this. PC gives the final OK." : "Only the department head, PC or an admin can decide on this checklist.")
    }

    if (input.action === "APPROVE" && outcome === "MOVE_TO_PC") {
        afterRow = { ...instance, approvalStage: "PC", hodApprovedBy: user.sub, hodApprovedAt: now, updatedAt: now }
        const [moved] = await db.update(checklistInstances).set({
            approvalStage: "PC", hodApprovedBy: user.sub, hodApprovedAt: now,
            approvalReminderSentAt: null, approvalEscalatedAt: null, updatedAt: now,
        }).where(and(eq(checklistInstances.id, id), eq(checklistInstances.verificationStatus, "PENDING_APPROVAL"), stageMatches))
        if (moved.affectedRows === 0) throw AppError.conflict("Someone already decided on this checklist. Refresh to see where it stands.")
        await saveItemRemarks(id, input.itemRemarks)
        notificationService
            .notifyChecklistPendingVerification({ _id: instance.id, title: instance.title, storeId: instance.storeId, assigneeIds: assigneeLinks.map((l) => l.userId) })
            .catch((err) => console.error("Failed to notify PC after the head approved:", err))
        await auditService.record({ entityType: "ChecklistInstance", entityId: id, action: "APPROVE", actorId: user.sub, before: instance, after: afterRow })
        await dropChecklistSummaries(assigneeLinks.map((l) => l.userId))
        const moving = await getPopulatedInstanceById(id)
        emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
        return moving!
    }

    if (input.action === "APPROVE") {
        afterRow = { ...instance, verificationStatus: "APPROVED", verifiedBy: user.sub, verifiedAt: now, verificationNote: input.note ?? null, updatedAt: now }
        const [approved] = await db.update(checklistInstances).set({
            verificationStatus: "APPROVED",
            verifiedBy: user.sub,
            verifiedAt: now,
            verificationNote: input.note ?? null,
            approvalStage: null,
            approvalReminderSentAt: null,
            approvalEscalatedAt: null,
            updatedAt: now,
        }).where(and(eq(checklistInstances.id, id), eq(checklistInstances.verificationStatus, "PENDING_APPROVAL"), stageMatches))
        if (approved.affectedRows === 0) throw AppError.conflict("Someone already decided on this checklist. Refresh to see where it stands.")
        await saveItemRemarks(id, input.itemRemarks)
    } else {
        afterRow = { ...instance, verificationStatus: "REJECTED", verificationNote: input.note ?? null, rejectionCount: instance.rejectionCount + 1, updatedAt: now }
        await db.transaction(async (tx) => {
            const [rejected] = await tx.update(checklistInstances).set({
                verificationStatus: "REJECTED",
                verificationNote: input.note ?? null,
                approvalStage: null,
                ...(stage === "HOD" ? { hodApprovedBy: null, hodApprovedAt: null } : {}),
                approvalReminderSentAt: null,
                approvalEscalatedAt: null,
                submitReminderSentAt: null,
                rejectionCount: sql`${checklistInstances.rejectionCount} + 1`,
                sentBackAt: now,
                sentBackFixBy: input.fixByHours ? new Date(now.getTime() + input.fixByHours * 3_600_000) : null,
                updatedAt: now,
            }).where(and(eq(checklistInstances.id, id), eq(checklistInstances.verificationStatus, "PENDING_APPROVAL"), stageMatches))
            if (rejected.affectedRows === 0) throw AppError.conflict("Someone already decided on this checklist. Refresh to see where it stands.")
            // Like every other send-back, a returned N/A is open again; left set, the app would offer a Submit the server refuses.
            await tx.update(checklistInstanceItems).set({
                isDone: false,
                isNotApplicable: false,
                completedAt: null,
                completedBy: null,
                sendBackPhotoOnly: false,
                updatedAt: now,
            }).where(eq(checklistInstanceItems.instanceId, id))
            await tx.update(checklistInstanceItemSubmissions).set({ isDone: false, isNotApplicable: false, completedAt: null, updatedAt: now })
                .where(sql`${checklistInstanceItemSubmissions.itemId} IN (SELECT id FROM ${checklistInstanceItems} WHERE ${checklistInstanceItems.instanceId} = ${id})`)
        })
    }

    notificationService
        .notifyChecklistVerificationResult({ _id: instance.id, title: instance.title, assigneeIds: fillerIds }, input.action, input.note)
        .catch((err) => console.error("Failed to notify checklist verification result:", err))

    await auditService.record({
        entityType: "ChecklistInstance",
        entityId: id,
        action: input.action === "APPROVE" ? "APPROVE" : "REJECT",
        actorId: user.sub,
        before: instance,
        after: afterRow,
    })

    await dropChecklistSummaries(assigneeLinks.map((l) => l.userId))
    const result = await getPopulatedInstanceById(id)
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    return result!
}

export const reopenApproval = async (id: string, user: AccessTokenPayload) => {
    if (user.role !== "ADMIN") throw AppError.forbidden("Only an admin can reopen an approval.")
    const [instance] = await db.select().from(checklistInstances).where(and(eq(checklistInstances.id, id), isNull(checklistInstances.deletedAt))).limit(1)
    if (!instance) throw AppError.notFound("Checklist instance not found")
    if (instance.verificationStatus !== "APPROVED") {
        throw AppError.badRequest("Only an approved checklist can be reopened for approval.")
    }

    const now = new Date()
    const [reopened] = await db.update(checklistInstances).set({
        verificationStatus: "PENDING_APPROVAL",
        approvalStage: "PC",
        verifiedBy: null,
        verifiedAt: null,
        verificationNote: null,
        approvalReminderSentAt: null,
        approvalEscalatedAt: null,
        updatedAt: now,
    }).where(and(eq(checklistInstances.id, id), eq(checklistInstances.verificationStatus, "APPROVED")))
    if (reopened.affectedRows === 0) throw AppError.conflict("This approval was just changed. Refresh to see where it stands.")

    await auditService.record({
        entityType: "ChecklistInstance", entityId: id, action: "REOPEN_APPROVAL", actorId: user.sub,
        before: { verificationStatus: instance.verificationStatus, verifiedBy: instance.verifiedBy, verifiedAt: instance.verifiedAt, verificationNote: instance.verificationNote },
        after: { verificationStatus: "PENDING_APPROVAL" },
    })
    const assigneeLinks = await db.select({ userId: checklistInstanceAssignees.userId }).from(checklistInstanceAssignees).where(eq(checklistInstanceAssignees.instanceId, id))
    await dropChecklistSummaries(assigneeLinks.map((l) => l.userId))
    emitChecklistEvent("checklist-instance:updated", { storeId: instance.storeId }, { instanceId: id })
    return getPopulatedInstanceById(id)
}
