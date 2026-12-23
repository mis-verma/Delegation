import { describe, expect, it } from "vitest"
import { alertTag, pathFor, webPushGone } from "./pushRules.js"

const none = { ticketId: null, taskId: null, checklistInstanceId: null }

describe("pathFor", () => {
    it.each([
        ["TODO_OVERDUE", "/todo"],
        ["TODO_DUE_SOON", "/todo"],
        ["ACCESS_REQUESTED", "/admin/directory?tab=users"],
        ["LEAVE_REQUESTED", "/leave"],
        ["SYSTEM_BACKUP_FAILED", "/admin/system-health"],
        ["WORK_HANDED_OVER", "/"],
        ["CHECKLIST_REMINDER_NUDGE", "/checklists"],
        ["CHECKLIST_UPCOMING", "/checklists"],
        ["CHECKLIST_DUE_COUNTDOWN", "/checklists"],
        ["CHECKLIST_OVERDUE", "/checklists"],
        ["APPROVAL_COVER_STARTED", "/tickets/approvals"],
        ["APPROVAL_COVER_STOPPED", "/tickets/approvals"],
        ["APPROVAL_COVER_RESTORED", "/tickets/approvals"],
        ["SOMETHING_ELSE", "/"],
    ])("opens the right page for %s", (type, path) => {
        expect(pathFor({ type, ...none })).toBe(path)
    })

    it("opens the ticket, delegation or checklist the alert is about", () => {
        expect(pathFor({ type: "TICKET_ASSIGNED", ...none, ticketId: "t1" })).toBe("/tickets?open=t1")
        expect(pathFor({ type: "TASK_ASSIGNED", ...none, taskId: "d1" })).toBe("/tasks?open=d1")
        expect(pathFor({ type: "CHECKLIST_OVERDUE", ...none, checklistInstanceId: "c1" })).toBe("/checklists/c1")
    })

    it("lets a fixed page win over an attached id, like the app does", () => {
        expect(pathFor({ type: "WORK_HANDED_OVER", ...none, ticketId: "t1" })).toBe("/")
    })
})

describe("alertTag", () => {
    it("keeps two alerts about nothing in particular apart", () => {
        const a = alertTag({ id: "n1", type: "TODO_OVERDUE", ...none })
        const b = alertTag({ id: "n2", type: "TODO_OVERDUE", ...none })
        expect(a).not.toBe(b)
    })

    it("lets a newer alert about the same ticket replace the older one", () => {
        const a = alertTag({ id: "n1", type: "TICKET_PROGRESS", ...none, ticketId: "t1" })
        const b = alertTag({ id: "n2", type: "TICKET_PROGRESS", ...none, ticketId: "t1" })
        expect(a).toBe(b)
    })
})

describe("webPushGone", () => {
    it.each([403, 404, 410])("drops a subscription the push service answers %i for", (status) => {
        expect(webPushGone(status)).toBe(true)
    })

    it.each([undefined, 400, 413, 429, 500])("keeps it on %s, which can pass", (status) => {
        expect(webPushGone(status)).toBe(false)
    })
})
