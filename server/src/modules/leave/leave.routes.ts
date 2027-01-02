import { Router } from "express"
import { authenticate, requireRole } from "../../middleware/auth/auth.js"
import { BI_ROLES, biScopeFor } from "../../utils/biScope.js"
import { asyncHandler } from "../../utils/asyncHandler.js"
import { routeParam } from "../../utils/routeParam.js"
import { settingsService } from "../settings/settings.service.js"
import { leaveService } from "./leave.service.js"
import { backdateLimitFor } from "./leaveRules.js"
import { createLeaveSchema, decideLeaveSchema, leaveStatsQuerySchema, previewLeaveQuerySchema, takeBackLeaveSchema } from "./leave.validation.js"
import { leaveStats } from "./leaveStats.js"

export const leaveRouter = Router()
leaveRouter.use(authenticate)

leaveRouter.get("/", asyncHandler(async (req, res) => {
    res.json({ success: true, data: await leaveService.list(req.user!) })
}))

// Leave figures for the BI dashboard: org-wide for the desk, one department for a head.
leaveRouter.get("/stats", requireRole(...BI_ROLES), asyncHandler(async (req, res) => {
    const { from, to, storeId, departmentId } = leaveStatsQuerySchema.parse(req.query)
    res.json({ success: true, data: await leaveStats(from, to, biScopeFor(req.user!, { storeId, departmentId })) })
}))

leaveRouter.get("/rules", (req, res) => {
    res.json({ success: true, data: { backdateDays: backdateLimitFor(req.user!.role), halfDayTime: settingsService.getCached().halfDayTime } })
})

leaveRouter.get("/preview", asyncHandler(async (req, res) => {
    res.json({ success: true, data: await leaveService.preview(req.user!, previewLeaveQuerySchema.parse(req.query)) })
}))

leaveRouter.post("/", asyncHandler(async (req, res) => {
    const input = createLeaveSchema.parse(req.body)
    const { leave, status, removedRuns, openTickets, openDelegations } = await leaveService.create(input, req.user!)
    res.status(201).json({ success: true, data: leave, status, removedRuns, openTickets, openDelegations })
}))

leaveRouter.post("/:id/approve", asyncHandler(async (req, res) => {
    res.json({ success: true, data: await leaveService.decide(routeParam(req, "id"), true, undefined, req.user!) })
}))

leaveRouter.post("/:id/decline", asyncHandler(async (req, res) => {
    const { note } = decideLeaveSchema.parse(req.body ?? {})
    res.json({ success: true, data: await leaveService.decide(routeParam(req, "id"), false, note, req.user!) })
}))

leaveRouter.post("/:id/take-back", asyncHandler(async (req, res) => {
    const { note } = takeBackLeaveSchema.parse(req.body ?? {})
    res.json({ success: true, data: await leaveService.takeBack(routeParam(req, "id"), note, req.user!) })
}))

leaveRouter.delete("/:id", asyncHandler(async (req, res) => {
    await leaveService.remove(routeParam(req, "id"), req.user!)
    res.json({ success: true })
}))
