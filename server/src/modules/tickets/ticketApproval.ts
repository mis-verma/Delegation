import { eq } from "drizzle-orm"
import { db } from "../../config/db.js"
import { users } from "../../db/schema/index.js"
import { isAdminOrPc, leadsDepartment, type DepartmentLead } from "../../utils/roles.js"
import { AppError } from "../../utils/AppError.js"
import { departmentHeadIds } from "../departments/departmentTeams.js"

export type ApprovalStage = "HOD" | "PC"

type Actor = DepartmentLead & { sub: string }

type StageTicket = {
  departmentId: string | null
  assigneeId: string | null
  userId: string
}

export const isDepartmentHead = (user: Actor, ticket: Pick<StageTicket, "departmentId">): boolean =>
  leadsDepartment(user, ticket.departmentId)

export const canApproveAtStage = (stage: ApprovalStage, ticket: StageTicket, user: Actor, isNamedReviewer: boolean): boolean => {
  if (user.role === "ADMIN") return true
  if (ticket.assigneeId === user.sub) return false
  if (stage === "HOD") return isDepartmentHead(user, ticket) && ticket.userId !== user.sub
  if (user.role === "PC") return true
  return isNamedReviewer
}

export const resolveGateDepartment = async (
  departmentId: string | null,
  assigneeId: string | null,
  strict = true,
): Promise<string | null> => {
  if (!assigneeId) return departmentId
  const [person] = await db.select({ departmentId: users.departmentId }).from(users).where(eq(users.id, assigneeId)).limit(1)
  const personDepartmentId = person?.departmentId ?? null
  if (!departmentId) return personDepartmentId
  if (strict && personDepartmentId && personDepartmentId !== departmentId) {
    throw AppError.badRequest("That person is not in the selected department. Pick the department they belong to so its head can approve.")
  }
  return departmentId
}

export const ticketNeedsHeadApproval = async (ticket: Pick<StageTicket, "departmentId">, actor: Actor): Promise<boolean> => {
  if (!ticket.departmentId) return false
  if (isDepartmentHead(actor, ticket)) return false
  const heads = await departmentHeadIds([ticket.departmentId], [actor.sub])
  return heads.length > 0
}

export const canApproveAssignment = (ticket: Pick<StageTicket, "departmentId">, user: Actor): boolean => {
  if (isAdminOrPc(user.role)) return true
  return isDepartmentHead(user, ticket)
}
