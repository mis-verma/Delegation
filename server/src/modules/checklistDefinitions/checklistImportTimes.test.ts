import { describe, expect, it } from "vitest"
import { parseClockText, parseTimeSlot } from "./checklistImportTimes.js"

describe("reading a time from a sheet cell", () => {
    it("reads 24-hour and 12-hour times", () => {
        expect(parseClockText("18:30")).toBe("18:30")
        expect(parseClockText("6:30 PM")).toBe("18:30")
        expect(parseClockText("6:30pm")).toBe("18:30")
        expect(parseClockText("9 am")).toBe("09:00")
        expect(parseClockText("12 AM")).toBe("00:00")
        expect(parseClockText("12:15 pm")).toBe("12:15")
        expect(parseClockText("6.30 p.m.")).toBe("18:30")
        expect(parseClockText("9 a.m.")).toBe("09:00")
        expect(parseClockText("0930")).toBe("09:30")
        expect(parseClockText("12 noon")).toBe("12:00")
        expect(parseClockText("24:00")).toBe("00:00")
    })

    it("reads the seconds Excel adds when it saves a CSV", () => {
        expect(parseClockText("9:30:00 AM")).toBe("09:30")
        expect(parseClockText("23:30:00")).toBe("23:30")
    })

    it("reads Excel time cells", () => {
        expect(parseClockText("1899-12-30T18:30:00.000Z")).toBe("18:30")
        expect(parseClockText("0.770833333")).toBe("18:30")
    })

    it("refuses nonsense", () => {
        expect(parseClockText("")).toBeNull()
        expect(parseClockText("25:00")).toBeNull()
        expect(parseClockText("13 pm")).toBeNull()
        expect(parseClockText("evening")).toBeNull()
    })
})

describe("reading a time slot", () => {
    it("splits on dash, en dash and 'to'", () => {
        expect(parseTimeSlot("9:30 AM - 6:30 PM")).toEqual({ opensTime: "09:30", cutoffTime: "18:30" })
        expect(parseTimeSlot("9:30 AM – 6:30 PM")).toEqual({ opensTime: "09:30", cutoffTime: "18:30" })
        expect(parseTimeSlot("10:00 to 13:00")).toEqual({ opensTime: "10:00", cutoffTime: "13:00" })
    })

    it.each([
        "9:30 AM - 11:30 PM", "9:30:00 AM - 11:30:00 PM", "9.30 AM - 11.30 PM", "9:30 a.m. to 11:30 p.m.", "9:30 AM till 11:30 PM",
        "9:30 AM until 11:30 PM", "9:30 AM / 11:30 PM", "9:30 AM ~ 11:30 PM", "0930 - 2330", "9:30\u00a0AM — 11:30\u00a0PM",
    ])("reads %s", (text) => {
        expect(parseTimeSlot(text)).toEqual({ opensTime: "09:30", cutoffTime: "23:30" })
    })

    it("closes in the evening when neither time says AM or PM, but keeps a 24-hour night shift", () => {
        expect(parseTimeSlot("9:30 - 6:30")).toEqual({ opensTime: "09:30", cutoffTime: "18:30" })
        expect(parseTimeSlot("9 AM - 6")).toEqual({ opensTime: "09:00", cutoffTime: "18:00" })
        expect(parseTimeSlot("9:30 - 11:30")).toEqual({ opensTime: "09:30", cutoffTime: "11:30" })
        expect(parseTimeSlot("22:00 - 06:00")).toEqual({ opensTime: "22:00", cutoffTime: "06:00" })
        expect(parseTimeSlot("16:00 - 06:00")).toEqual({ opensTime: "16:00", cutoffTime: "06:00" })
        expect(parseTimeSlot("10 PM - 6 AM")).toEqual({ opensTime: "22:00", cutoffTime: "06:00" })
    })

    it("borrows the meridiem from the end time only when that keeps the start before the end", () => {
        expect(parseTimeSlot("4 - 6 PM")).toEqual({ opensTime: "16:00", cutoffTime: "18:00" })
        expect(parseTimeSlot("9:30 - 6:30 PM")).toEqual({ opensTime: "09:30", cutoffTime: "18:30" })
    })

    it("gives up on a single time or garbage", () => {
        expect(parseTimeSlot("6:30 PM")).toBeNull()
        expect(parseTimeSlot("morning - evening")).toBeNull()
    })
})
