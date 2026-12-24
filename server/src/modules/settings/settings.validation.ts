import { z } from "zod"
import { tatHoursSchema } from "../../utils/tatLimits.js"
import { MAX_ALARM_TIMES } from "../checklistInstances/alarmSnooze.js"

const alarmTimesSchema = z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 11:00."))
    .min(1, "Keep at least one alarm time.")
    .max(MAX_ALARM_TIMES, `Use at most ${MAX_ALARM_TIMES} alarm times.`)
    .refine((times) => new Set(times).size === times.length, "Two alarm times are the same.")
    .transform((times) => [...times].sort())

export const updateSettingsSchema = z.object({
    defaultTatHours : tatHoursSchema.optional(),
    maxUploadSizeMb : z.number().positive().optional(),
    maxUploadFiles : z.number().int().positive().optional(),
    allowedImageTypes : z.array(z.string().min(1)).optional(),
    maintenanceMode : z.boolean().optional(),
    maintenanceMessage : z.string().max(500).nullable().optional(),
    notifyTaskDeadlineReminders : z.boolean().optional(),
    notifyChecklistOverdueReminders : z.boolean().optional(),
    checklistAlarmTimes : alarmTimesSchema.optional(),
    liveOnlyAttachments : z.boolean().optional(),
    requireAdminLoginCode : z.boolean().optional(),
    accessTokenExpiresMinutes : z.number().int().min(1).max(1440).optional(),
    refreshTokenExpiresDays : z.number().int().min(1).max(365).optional(),
    orgName : z.string().trim().min(1, "Organization name can't be empty").max(191).optional(),
    androidAppUrl : z.string().trim().url("Paste a full link starting with https://").startsWith("https://", "Paste a full link starting with https://").max(500).nullable().optional(),
    iosAppUrl : z.string().trim().url("Paste a full link starting with https://").startsWith("https://", "Paste a full link starting with https://").max(500).nullable().optional(),
    auditRetentionDays : z.number().int().min(0).max(3650).optional(),
    checklistAuditRetentionDays : z.number().int().min(0).max(3650).optional(),
    notificationRetentionDays : z.number().int().min(0).max(3650).optional(),
    inboundMessageRetentionDays : z.number().int().min(0).max(3650).optional(),
    autoCloseDays : z.number().int().min(0).max(30).optional(),
    loginCodeProof : z.string().trim().regex(/^[0-9]{6}$/, "Enter the 6-digit code from your email.").optional(),
    employeeIdPrefix : z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,12}$/, "Use 1 to 12 letters or numbers.").optional(),
    categoryDepartmentId : z.string().min(1).nullable().optional(),
    categoryPriority : z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).nullable().optional(),
    categoryTatHours : tatHoursSchema.nullable().optional(),
    categoryHeadWhenBlank : z.boolean().optional(),
})

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>