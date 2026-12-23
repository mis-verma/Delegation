type AlertTarget = { type?: string; ticketId: string | null; taskId: string | null; checklistInstanceId: string | null }

/** Alerts that open a fixed page whatever they point at. Keep in step with notificationPath in client/src/features/notifications/notificationDisplay.ts. */
const PATH_BY_TYPE_PREFIX: ReadonlyArray<readonly [string, string]> = [
    ["SYSTEM_", "/admin/system-health"],
    ["WORK_HANDED_OVER", "/"],
    ["LEAVE_", "/leave"],
    ["ACCESS_", "/admin/directory?tab=users"],
    ["TODO_", "/todo"],
    ["APPROVAL_COVER_", "/tickets/approvals"],
]

const FALLBACK_PATH_BY_TYPE: Readonly<Record<string, string>> = {
    CHECKLIST_REMINDER_NUDGE: "/checklists",
    // One notice about several checklists has no single run to open.
    CHECKLIST_UPCOMING: "/checklists",
    CHECKLIST_DUE_COUNTDOWN: "/checklists",
    CHECKLIST_OVERDUE: "/checklists",
}

/** The page a tapped phone or browser alert opens. */
export const pathFor = (n: AlertTarget) => {
    const fixed = PATH_BY_TYPE_PREFIX.find(([prefix]) => n.type?.startsWith(prefix))
    if (fixed) return fixed[1]
    if (n.ticketId) return `/tickets?open=${n.ticketId}`
    if (n.taskId) return `/tasks?open=${n.taskId}`
    if (n.checklistInstanceId) return `/checklists/${n.checklistInstanceId}`
    return (n.type && FALLBACK_PATH_BY_TYPE[n.type]) || "/"
}

/** A newer alert with the same tag replaces the older one on the phone, so alerts about nothing in particular each keep their own. */
export const alertTag = (n: AlertTarget & { id: string; type: string }) =>
    `n-${n.type}-${n.ticketId ?? n.taskId ?? n.checklistInstanceId ?? n.id}`

/**
 * Push service answers that mean this browser's subscription will never work again: 404/410 it expired, 403 it was
 * made with the server's old key. The browser subscribes afresh the next time the app starts.
 */
const GONE_STATUSES: ReadonlySet<number> = new Set([403, 404, 410])

export const webPushGone = (status: number | undefined) => status !== undefined && GONE_STATUSES.has(status)
