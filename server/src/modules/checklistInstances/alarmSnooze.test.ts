import { describe, expect, it } from "vitest"
import { SNOOZE_CHOICES_BY_KIND, alarmKindOf, latestAlarmSlot, snoozeFits, snoozeUntil } from "./alarmSnooze.js"

const IST = 330
const utc = (iso: string) => Date.parse(`${iso}Z`)

describe("alarm snooze", () => {
    it("adds 30 minutes or 2 hours", () => {
        expect(snoozeUntil("30m", utc("2027-01-07T05:00:00"), IST).toISOString()).toBe("2027-01-07T05:30:00.000Z")
        expect(snoozeUntil("2h", utc("2027-01-07T05:00:00"), IST).toISOString()).toBe("2027-01-07T07:00:00.000Z")
    })

    it("waits until the 11 AM alarm of the next local day for until tomorrow", () => {
        expect(snoozeUntil("tomorrow", utc("2027-01-07T05:00:00"), IST).toISOString()).toBe("2027-01-08T05:30:00.000Z")
        expect(snoozeUntil("tomorrow", utc("2027-01-07T19:00:00"), IST).toISOString()).toBe("2027-01-09T05:30:00.000Z")
    })

    it("offers the long snoozes only on due-day alarms", () => {
        expect(SNOOZE_CHOICES_BY_KIND.DUE).toEqual(["30m", "2h", "tomorrow"])
        expect(SNOOZE_CHOICES_BY_KIND.CLOSING).toEqual(["10m", "30m"])
    })

    it("rings before closing for daily and one-time runs, on the due day for the rest", () => {
        expect(alarmKindOf("DAILY")).toBe("CLOSING")
        expect(alarmKindOf("ONE_TIME")).toBe("CLOSING")
        expect(alarmKindOf("MONTHLY")).toBe("DUE")
        expect(alarmKindOf("WEEKLY")).toBe("DUE")
    })

    it("refuses a snooze longer than the alarm offers", () => {
        const now = utc("2027-01-07T05:00:00")
        expect(snoozeFits("CLOSING", "10m", now, IST)).toBe(true)
        expect(snoozeFits("CLOSING", "30m", now, IST)).toBe(true)
        expect(snoozeFits("CLOSING", "2h", now, IST)).toBe(false)
        expect(snoozeFits("CLOSING", "tomorrow", now, IST)).toBe(false)
        expect(snoozeFits("DUE", "tomorrow", now, IST)).toBe(true)
        // An older phone still sends 10 minutes; shorter than offered is fine.
        expect(snoozeFits("DUE", "10m", now, IST)).toBe(true)
    })
})

describe("alarm times", () => {
    const at = (ms: number) => new Date(ms).toISOString()

    it("rings at 11 AM and 4 PM local time", () => {
        // 11:00 IST is 05:30 UTC; 16:00 IST is 10:30 UTC.
        expect(at(latestAlarmSlot(utc("2027-01-07T05:30:00"), IST))).toBe("2027-01-07T05:30:00.000Z")
        expect(at(latestAlarmSlot(utc("2027-01-07T08:00:00"), IST))).toBe("2027-01-07T05:30:00.000Z")
        expect(at(latestAlarmSlot(utc("2027-01-07T10:30:00"), IST))).toBe("2027-01-07T10:30:00.000Z")
        expect(at(latestAlarmSlot(utc("2027-01-07T17:00:00"), IST))).toBe("2027-01-07T10:30:00.000Z")
    })

    it("counts yesterday's 4 PM as the latest before today's 11 AM", () => {
        expect(at(latestAlarmSlot(utc("2027-01-07T04:00:00"), IST))).toBe("2027-01-06T10:30:00.000Z")
        // Just after local midnight (19:00 UTC is 00:30 IST the next day).
        expect(at(latestAlarmSlot(utc("2027-01-07T19:00:00"), IST))).toBe("2027-01-07T10:30:00.000Z")
    })
})
