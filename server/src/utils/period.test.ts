import { describe, expect, it } from "vitest"
import { dueDaysBetween, getCurrentPeriod, getOpenCycle, getUpcomingPeriod, nextCycleToOpen, nextDueToOpen, openCyclesBetween } from "./period.js"

const start = new Date("2026-10-16T00:00:00.000Z")
const at = (iso: string) => new Date(iso)

describe("getUpcomingPeriod", () => {
  it("shows the next weekly run three days before it starts", () => {
    expect(getUpcomingPeriod("WEEKLY", start, at("2026-10-20T06:00:00.000Z"), 330)?.periodKey).toBe("2026-10-23")
    expect(getUpcomingPeriod("WEEKLY", start, at("2026-10-19T20:00:00.000Z"), 330)?.periodKey).toBe("2026-10-23")
  })

  it("stays quiet earlier than three days", () => {
    expect(getUpcomingPeriod("WEEKLY", start, at("2026-10-18T06:00:00.000Z"), 330)).toBeNull()
  })

  it("never applies to daily or one-time runs", () => {
    expect(getUpcomingPeriod("DAILY", start, at("2026-10-22T06:00:00.000Z"), 330)).toBeNull()
    expect(getUpcomingPeriod("ONE_TIME", start, at("2026-10-22T06:00:00.000Z"), 330)).toBeNull()
  })

  it("covers months and the very first run", () => {
    expect(getUpcomingPeriod("MONTHLY", start, at("2026-11-27T06:00:00.000Z"), 330)?.periodKey).toBe("2026-11-30")
    expect(getUpcomingPeriod("WEEKLY", start, at("2026-10-14T06:00:00.000Z"), 330)?.periodKey).toBe("2026-10-16")
  })
})


describe("getCurrentPeriod for weekly and monthly runs", () => {
  it("is one day long and only exists on the chosen day", () => {
    const onDay = getCurrentPeriod("WEEKLY", start, at("2026-10-23T06:00:00.000Z"), 330)
    expect(onDay?.periodKey).toBe("2026-10-23")
    expect(onDay && onDay.periodEnd.getTime() - onDay.periodStart.getTime()).toBe(86_400_000)
    expect(getCurrentPeriod("WEEKLY", start, at("2026-10-25T06:00:00.000Z"), 330)).toBeNull()
  })

  it("is due on the last day of each month, not the start day", () => {
    expect(getCurrentPeriod("MONTHLY", start, at("2026-10-31T06:00:00.000Z"), 330)?.periodKey).toBe("2026-10-31")
    expect(getCurrentPeriod("MONTHLY", start, at("2026-11-30T06:00:00.000Z"), 330)?.periodKey).toBe("2026-11-30")
    expect(getCurrentPeriod("MONTHLY", start, at("2026-11-16T06:00:00.000Z"), 330)).toBeNull()
    expect(getCurrentPeriod("MONTHLY", start, at("2026-10-10T06:00:00.000Z"), 330)).toBeNull()
  })

  it("is due on February's last day, 28 or 29", () => {
    const jan31 = new Date("2026-01-31T00:00:00.000Z")
    expect(getCurrentPeriod("MONTHLY", jan31, at("2026-02-28T06:00:00.000Z"), 330)?.periodKey).toBe("2026-02-28")
    expect(getCurrentPeriod("MONTHLY", jan31, at("2026-02-27T06:00:00.000Z"), 330)).toBeNull()
    expect(getCurrentPeriod("MONTHLY", jan31, at("2028-02-29T06:00:00.000Z"), 330)?.periodKey).toBe("2028-02-29")
  })

  it("steps quarterly and yearly runs", () => {
    expect(getCurrentPeriod("QUARTERLY", start, at("2027-01-16T06:00:00.000Z"), 330)?.periodKey).toBe("2027-01-16")
    expect(getCurrentPeriod("QUARTERLY", start, at("2026-11-16T06:00:00.000Z"), 330)).toBeNull()
    expect(getCurrentPeriod("YEARLY", start, at("2027-10-16T06:00:00.000Z"), 330)?.periodKey).toBe("2027-10-16")
  })

  it("shows the monthly run only in the three days before it", () => {
    expect(getUpcomingPeriod("MONTHLY", start, at("2026-11-26T06:00:00.000Z"), 330)).toBeNull()
    expect(getUpcomingPeriod("MONTHLY", start, at("2026-11-27T06:00:00.000Z"), 330)?.periodKey).toBe("2026-11-30")
    expect(getUpcomingPeriod("MONTHLY", start, at("2026-11-30T06:00:00.000Z"), 330)).toBeNull()
  })
})

describe("twice a week and twice a month", () => {
  const mon = new Date("2026-10-05T00:00:00.000Z")

  it("runs on exactly the two picked weekdays", () => {
    const picked = [1, 4]
    expect(getCurrentPeriod("TWICE_WEEKLY", mon, at("2026-10-12T06:00:00.000Z"), 330, picked)?.periodKey).toBe("2026-10-12")
    expect(getCurrentPeriod("TWICE_WEEKLY", mon, at("2026-10-15T06:00:00.000Z"), 330, picked)?.periodKey).toBe("2026-10-15")
    expect(getCurrentPeriod("TWICE_WEEKLY", mon, at("2026-10-13T06:00:00.000Z"), 330, picked)).toBeNull()
  })

  it("runs on the two picked dates and clamps to month end", () => {
    const picked = [1, 31]
    expect(getCurrentPeriod("TWICE_MONTHLY", mon, at("2026-11-01T06:00:00.000Z"), 330, picked)?.periodKey).toBe("2026-11-01")
    expect(getCurrentPeriod("TWICE_MONTHLY", mon, at("2026-11-30T06:00:00.000Z"), 330, picked)?.periodKey).toBe("2026-11-30")
    expect(getCurrentPeriod("TWICE_MONTHLY", mon, at("2026-11-15T06:00:00.000Z"), 330, picked)).toBeNull()
  })

  it("opens three days early and stays idle with no picked days", () => {
    expect(getUpcomingPeriod("TWICE_WEEKLY", mon, at("2026-10-12T06:00:00.000Z"), 330, 3, [1, 4])?.periodKey).toBe("2026-10-15")
    expect(getCurrentPeriod("TWICE_WEEKLY", mon, at("2026-10-12T06:00:00.000Z"), 330, null)).toBeNull()
  })
})

describe("an exhibition roster", () => {
  const roster = [{ start: "2026-12-02", end: "2026-12-05" }, { start: "2026-12-08", end: "2026-12-11" }]
  const anchor = new Date("2026-12-02T00:00:00.000Z")
  const on = (iso: string) => getCurrentPeriod("DAILY", anchor, at(iso), 330, null, roster)

  it("is one run for the whole exhibition, keyed by its first day", () => {
    const first = on("2026-12-02T06:00:00.000Z")
    expect(first?.periodKey).toBe("2026-12-02")
    expect(first?.periodStart.toISOString()).toBe("2026-12-02T00:00:00.000Z")
    expect(first?.periodEnd.toISOString()).toBe("2026-12-06T00:00:00.000Z")
    expect(on("2026-12-04T06:00:00.000Z")?.periodKey).toBe("2026-12-02")
    expect(on("2026-12-05T06:00:00.000Z")?.periodKey).toBe("2026-12-02")
  })

  it("has no run between exhibitions or after the last one", () => {
    expect(on("2026-12-06T06:00:00.000Z")).toBeNull()
    expect(on("2026-12-07T06:00:00.000Z")).toBeNull()
    expect(on("2026-12-12T06:00:00.000Z")).toBeNull()
  })

  it("never shows an exhibition's run before its first day", () => {
    const ahead = (iso: string) => getUpcomingPeriod("DAILY", anchor, at(iso), 330, undefined, null, roster)
    expect(ahead("2026-11-25T06:00:00.000Z")).toBeNull()
    expect(ahead("2026-12-01T06:00:00.000Z")).toBeNull()
    expect(ahead("2026-12-07T06:00:00.000Z")).toBeNull()
  })

  it("keeps an ordinary daily checklist with no upcoming run", () => {
    expect(getUpcomingPeriod("DAILY", anchor, at("2026-11-30T06:00:00.000Z"), 330)).toBeNull()
    expect(getUpcomingPeriod("DAILY", anchor, at("2026-11-30T06:00:00.000Z"), 330, undefined, null, [])).toBeNull()
  })

  it("starts a fresh run for the next exhibition", () => {
    const next = on("2026-12-08T06:00:00.000Z")
    expect(next?.periodKey).toBe("2026-12-08")
    expect(next?.periodEnd.toISOString()).toBe("2026-12-12T00:00:00.000Z")
  })

  it("follows the organisation's local day, not UTC", () => {
    expect(on("2026-12-01T19:00:00.000Z")?.periodKey).toBe("2026-12-02")
    expect(on("2026-12-05T19:00:00.000Z")).toBeNull()
  })

  it("leaves an ordinary daily checklist as one run per day", () => {
    expect(getCurrentPeriod("DAILY", anchor, at("2026-12-04T06:00:00.000Z"), 330)?.periodKey).toBe("2026-12-04")
    expect(getCurrentPeriod("DAILY", anchor, at("2026-12-04T06:00:00.000Z"), 330, null, [])?.periodKey).toBe("2026-12-04")
  })
})

describe("per-checklist early days and a picked monthly date", () => {
  const jan = new Date("2027-01-01T00:00:00.000Z")

  it("is due on the picked date every month, and on the last day in shorter months", () => {
    expect(getCurrentPeriod("MONTHLY", jan, at("2027-01-07T06:00:00.000Z"), 330, [7])?.periodKey).toBe("2027-01-07")
    expect(getCurrentPeriod("MONTHLY", jan, at("2027-01-31T06:00:00.000Z"), 330, [7])).toBeNull()
    expect(getCurrentPeriod("MONTHLY", jan, at("2027-02-28T06:00:00.000Z"), 330, [30])?.periodKey).toBe("2027-02-28")
  })

  it("keeps the last day of the month when no date is picked", () => {
    expect(getCurrentPeriod("MONTHLY", jan, at("2027-01-31T06:00:00.000Z"), 330, null)?.periodKey).toBe("2027-01-31")
    expect(getCurrentPeriod("MONTHLY", jan, at("2027-01-31T06:00:00.000Z"), 330, [])?.periodKey).toBe("2027-01-31")
  })

  it("shows the next run as many days early as the checklist says", () => {
    expect(getUpcomingPeriod("MONTHLY", jan, at("2027-01-02T06:00:00.000Z"), 330, 5, [7])?.periodKey).toBe("2027-01-07")
    expect(getUpcomingPeriod("MONTHLY", jan, at("2027-01-01T06:00:00.000Z"), 330, 5, [7])).toBeNull()
    expect(getUpcomingPeriod("MONTHLY", jan, at("2027-01-06T06:00:00.000Z"), 330, 0, [7])).toBeNull()
  })

  it("lists the due dates in a range for the calendar", () => {
    expect(dueDaysBetween("MONTHLY", jan, 330, [7], "2027-01-01", "2027-03-31")).toEqual(["2027-01-07", "2027-02-07", "2027-03-07"])
    expect(dueDaysBetween("QUARTERLY", new Date("2026-07-31T00:00:00.000Z"), 330, null, "2026-07-01", "2027-02-28")).toEqual(["2026-07-31", "2026-10-31", "2027-01-31"])
    expect(dueDaysBetween("DAILY", jan, 330, null, "2027-01-01", "2027-01-31")).toEqual([])
  })
})

describe("getOpenCycle", () => {
  const cycle = (recurrence: "WEEKLY" | "MONTHLY", now: string, from = start) => {
    const found = getOpenCycle(recurrence, from, at(now), 330)
    return found && [found.periodKey, found.earlyDays, found.firstDay.toISOString().slice(0, 10)]
  }

  it("runs a week from Monday to Sunday", () => {
    expect(cycle("WEEKLY", "2026-10-19T06:00:00.000Z")).toEqual(["2026-10-25", 6, "2026-10-19"])
    expect(cycle("WEEKLY", "2026-10-25T06:00:00.000Z")).toEqual(["2026-10-25", 6, "2026-10-19"])
    // Already Monday in India, still Sunday in UTC.
    expect(cycle("WEEKLY", "2026-10-25T19:00:00.000Z")).toEqual(["2026-11-01", 6, "2026-10-26"])
  })

  it("runs a month from the 1st to its last day", () => {
    expect(cycle("MONTHLY", "2026-12-15T06:00:00.000Z")).toEqual(["2026-12-31", 30, "2026-12-01"])
    expect(cycle("MONTHLY", "2027-02-01T06:00:00.000Z")).toEqual(["2027-02-28", 27, "2027-02-01"])
  })

  it("opens on the start date in the cycle it starts in, and not before", () => {
    expect(cycle("WEEKLY", "2026-10-16T06:00:00.000Z")).toEqual(["2026-10-18", 2, "2026-10-12"])
    expect(cycle("MONTHLY", "2026-10-15T06:00:00.000Z")).toBeNull()
  })

  it("lists the due days between two days", () => {
    expect(openCyclesBetween("WEEKLY", start, 330, "2026-10-01", "2026-10-31")).toEqual([{ dueOn: "2026-10-18", earlyDays: 2 }, { dueOn: "2026-10-25", earlyDays: 6 }])
    expect(openCyclesBetween("MONTHLY", start, 330, "2026-11-10", "2027-01-31").map((c) => c.dueOn)).toEqual(["2026-11-30", "2026-12-31", "2027-01-31"])
  })
})

describe("nextDueToOpen", () => {
  const now = at("2026-12-26T06:00:00.000Z")
  it("skips the run that is already open and gives the next one", () => {
    expect(nextDueToOpen("MONTHLY", start, now, 330, 5, [28])).toBe("2027-01-28")
    expect(nextDueToOpen("MONTHLY", start, now, 330, 1, [28])).toBe("2026-12-28")
  })
  it("finds quarterly and yearly days far ahead", () => {
    expect(nextDueToOpen("QUARTERLY", start, now, 330, 5, null)).toBe("2027-01-16")
    expect(nextDueToOpen("YEARLY", at("2026-12-20T00:00:00.000Z"), now, 330, 5, null)).toBe("2027-12-20")
  })
  it("starts from the first due day of a checklist that has not begun", () => {
    expect(nextDueToOpen("YEARLY", at("2027-03-31T00:00:00.000Z"), now, 330, 5, null)).toBe("2027-03-31")
  })
  it("has nothing for daily and one-time ones", () => {
    expect(nextDueToOpen("DAILY", start, now, 330, 0, null)).toBeNull()
    expect(nextDueToOpen("ONE_TIME", start, now, 330, 0, null)).toBeNull()
  })
})

describe("nextCycleToOpen", () => {
  const now = at("2026-12-26T06:00:00.000Z")
  it("opens with the following Monday or the 1st", () => {
    expect(nextCycleToOpen("WEEKLY", start, now, 330)).toEqual({ dueOn: "2027-01-03", earlyDays: 6 })
    expect(nextCycleToOpen("MONTHLY", start, now, 330)).toEqual({ dueOn: "2027-01-31", earlyDays: 30 })
  })
  it("opens on its start date when that is still ahead", () => {
    expect(nextCycleToOpen("MONTHLY", at("2026-12-29T00:00:00.000Z"), now, 330)).toEqual({ dueOn: "2026-12-31", earlyDays: 2 })
  })
})
