import { departmentHeadIds } from "../departments/departmentTeams.js"
import { settingsService } from "../settings/settings.service.js"
import { storeManagerIdsOf } from "../stores/storeManagers.js"
import { dayPartText, isHalfDay, type DayPart } from "./dayPart.js"
import { leaveUserIdsOn } from "./leaveLookup.js"
import { activeVerifierIds, formatWaiting, notifyMany } from "../notifications/notificationCore.js"

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })

export type LeaveDays = { startDate: string; endDate: string; dayPart: DayPart }

/** "5 Jan", "5 Jan to 8 Jan" or "5 Jan (first half, until 2:00 pm)". */
export const leaveRangeText = ({ startDate, endDate, dayPart }: LeaveDays) => {
    const from = DAY.format(new Date(`${startDate}T00:00:00Z`))
    if (isHalfDay(dayPart)) return `${from} (${dayPartText(dayPart, settingsService.getCached().halfDayTime)})`
    return startDate === endDate ? from : `${from} to ${DAY.format(new Date(`${endDate}T00:00:00Z`))}`
}

const leaveNoun = ({ dayPart }: LeaveDays) => (isHalfDay(dayPart) ? "half-day leave" : "leave")

type Person = { id: string; name: string; departmentId: string | null }

/** Everyone who can decide on this person's leave: the heads of the department, the manager of the store, Admin and PC. */
const approversFor = async (person: Pick<Person, "id" | "departmentId">) => {
    const [heads, managers, desk] = await Promise.all([
        person.departmentId ? departmentHeadIds([person.departmentId], [person.id]) : [],
        storeManagerIdsOf(person.id),
        activeVerifierIds(),
    ])
    return [...new Set([...heads, ...managers, ...desk])].filter((id) => id !== person.id)
}

export const notifyLeaveRequested = async (person: Person, days: LeaveDays) => {
    await notifyMany(await approversFor(person), {
        type: "LEAVE_REQUESTED",
        title: isHalfDay(days.dayPart) ? "Half-day request" : "Leave request",
        message: `${person.name} asked for ${leaveNoun(days)} on ${leaveRangeText(days)}. Please approve or reject it within a day on the Leave page.`,
    })
}

/** Tells the person, and the other approvers so that nobody opens a request that is already settled. */
export const notifyLeaveDecided = async (person: Person, approved: boolean, by: { id: string; name: string }, days: LeaveDays, note: string | null) => {
    const range = leaveRangeText(days)
    const noun = leaveNoun(days)
    const skipped = isHalfDay(days.dayPart) ? "Checklists that fall in that half are skipped. The rest stay with you." : "Your checklists are skipped on those days."
    await notifyMany([person.id], {
        type: approved ? "LEAVE_APPROVED" : "LEAVE_DECLINED",
        title: approved ? "Leave approved" : "Leave rejected",
        message: approved
            ? `${by.name} approved your ${noun} on ${range}. ${skipped}`
            : `${by.name} rejected your ${noun} on ${range}.${note ? ` Reason: ${note}` : ""}`,
    })
    await notifyMany((await approversFor(person)).filter((id) => id !== by.id), {
        type: "LEAVE_DECIDED",
        title: approved ? "Leave approved" : "Leave rejected",
        message: `${by.name} ${approved ? "approved" : "rejected"} ${person.name}'s ${noun} on ${range}.`,
    })
}

/** The person counted on this leave, so they hear that it is off and why. */
export const notifyLeaveTakenBack = async (person: Person, by: { id: string; name: string }, days: LeaveDays, note: string, isOver: boolean) => {
    const leave = `${leaveNoun(days)} on ${leaveRangeText(days)}`
    await notifyMany([person.id], {
        type: "LEAVE_DECLINED",
        title: "Approved leave rejected",
        message: `${by.name} rejected your ${leave}, which was approved before.${isOver ? "" : " You are expected at work, and your checklists come back."} Reason: ${note}`,
    })
    await notifyMany((await approversFor(person)).filter((id) => id !== by.id), {
        type: "LEAVE_DECIDED",
        title: "Approved leave rejected",
        message: `${by.name} rejected ${person.name}'s ${leave}, which was approved before. Reason: ${note}`,
    })
}

type WaitingLeave = LeaveDays & { person: Person; hours: number }

/** Reminds everyone who can decide, apart from those who are on leave themselves today. */
export const notifyLeaveReminder = async (leave: WaitingLeave, today: string) => {
    const approvers = await approversFor(leave.person)
    const away = await leaveUserIdsOn(today, approvers)
    await notifyMany(approvers.filter((id) => !away.has(id)), {
        type: "LEAVE_REMINDER",
        title: "Leave request still waiting",
        message: `${leave.person.name} asked for ${leaveNoun(leave)} on ${leaveRangeText(leave)} and has waited ${formatWaiting(leave.hours)}. Please approve or reject it on the Leave page.`,
    })
}
