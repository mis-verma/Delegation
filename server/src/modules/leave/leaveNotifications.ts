import { env } from "../../config/env.js"
import { departmentHeadIds } from "../departments/departmentTeams.js"
import { activeVerifierIds, formatWaiting, notifyMany } from "../notifications/notificationCore.js"

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })

export const leaveRangeText = (startDate: string, endDate: string) => {
    const from = DAY.format(new Date(`${startDate}T00:00:00Z`))
    return startDate === endDate ? from : `${from} to ${DAY.format(new Date(`${endDate}T00:00:00Z`))}`
}

const MOMENT = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" })

/** An org-local "Tue, 16 Dec, 10:00 am" for the automatic approval time. */
export const leaveMomentText = (at: Date) => MOMENT.format(new Date(at.getTime() + env.CHECKLIST_TIMEZONE_OFFSET_MINUTES * 60_000))

const finalApproversFor = async (personId: string) => (await activeVerifierIds()).filter((id) => id !== personId)

/** The department's heads, or PC and Admin when it has none. */
const approversFor = async (person: { id: string; departmentId: string | null }) => {
    const heads = person.departmentId ? await departmentHeadIds([person.departmentId], [person.id]) : []
    return heads.length ? heads : finalApproversFor(person.id)
}

export const notifyLeaveRequested = async (person: { id: string; name: string; departmentId: string | null }, startDate: string, endDate: string, autoApproveAt: Date) => {
    await notifyMany(await approversFor(person), {
        type: "LEAVE_REQUESTED",
        title: "Leave request",
        message: `${person.name} asked for leave on ${leaveRangeText(startDate, endDate)}. Approve or decline it on the Leave page. If nobody decides, it is approved automatically on ${leaveMomentText(autoApproveAt)}.`,
    })
}

export const notifyLeaveDecided = async (personId: string, approved: boolean, deciderName: string, startDate: string, endDate: string, note: string | null) => {
    const range = leaveRangeText(startDate, endDate)
    await notifyMany([personId], {
        type: approved ? "LEAVE_APPROVED" : "LEAVE_DECLINED",
        title: approved ? "Leave approved" : "Leave declined",
        message: approved
            ? `${deciderName} approved your leave on ${range}. Your checklists are skipped on those days.`
            : `${deciderName} declined your leave on ${range}.${note ? ` Note: ${note}` : ""}`,
    })
}

/** Nobody decided in time: tell the person and whoever should have decided. */
export const notifyLeaveAutoApproved = async (person: { id: string; name: string; departmentId: string | null }, startDate: string, endDate: string) => {
    const range = leaveRangeText(startDate, endDate)
    await notifyMany([person.id], {
        type: "LEAVE_APPROVED",
        title: "Leave approved automatically",
        message: `Your leave on ${range} was approved automatically because nobody decided in time. Your checklists are skipped on those days.`,
    })
    await notifyMany(await approversFor(person), {
        type: "LEAVE_AUTO_APPROVED",
        title: "Leave approved automatically",
        message: `${person.name}'s leave on ${range} was approved automatically because nobody decided in time. You can still remove it on the Leave page.`,
    })
}

type WaitingLeave = { personId: string; personName: string; startDate: string; endDate: string; hours: number; autoApproveAt: Date }

/** Reminds the HODs who are not away today, or PC and Admin when there is none to ask. */
export const notifyLeaveHodReminder = async (leave: WaitingLeave, headIds: string[]) => {
    const recipients = headIds.length ? headIds : await finalApproversFor(leave.personId)
    await notifyMany(recipients, {
        type: "LEAVE_REMINDER",
        title: "Leave request still waiting",
        message: `${leave.personName} asked for leave on ${leaveRangeText(leave.startDate, leave.endDate)} and has waited ${formatWaiting(leave.hours)}. It is approved automatically on ${leaveMomentText(leave.autoApproveAt)} unless you decline it first.`,
    })
}
