import type { Request, Response } from "express"
import { z } from "zod"
import { asyncHandler } from "../../../utils/asyncHandler.js"
import { EXPLORER_MODULES } from "../scoreExplorer.js"
import { dayField, dayRange, optionalId, recurrenceField, recurrenceFilter } from "../score.validation.js"
import { scoreEmailService } from "./scoreEmail.service.js"
import { REPORT_SUBJECTS } from "./scoreEmail.subject.js"

export const MAX_RECIPIENTS = 20

const sendSchema = z
    .object({
        subject: z.enum(REPORT_SUBJECTS),
        id: optionalId,
        from: dayField,
        to: dayField,
        module: z.enum(EXPLORER_MODULES).optional(),
        recurrence: recurrenceField,
        recipientIds: z.array(z.string().min(1).max(191)).min(1, "Pick at least one person").max(MAX_RECIPIENTS, `Pick at most ${MAX_RECIPIENTS} people`),
        note: z.string().trim().max(500, "Keep the note under 500 characters").optional(),
    })
    .refine(dayRange, "Pick at most one year, and From must be on or before To")
    .refine((q) => q.subject === "org" || !!q.id, "Pick what the report is about")

export const scoreEmailController = {
    recipients: asyncHandler(async (req: Request, res: Response) => {
        res.json({ success: true, data: await scoreEmailService.recipients(req.user!) })
    }),
    send: asyncHandler(async (req: Request, res: Response) => {
        const { recurrence, ...rest } = sendSchema.parse(req.body)
        res.json({ success: true, data: await scoreEmailService.send(req.user!, { ...rest, recurrence: recurrenceFilter(recurrence) }) })
    }),
}
