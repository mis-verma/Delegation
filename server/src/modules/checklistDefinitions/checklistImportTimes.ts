const CLOCK = /^(\d{1,2})(?:[:. ]?(\d{2}))?(?::\d{2}(?:\.\d+)?)? ?(am|pm)?$/
const ISO_TIME = /T(\d{2}):(\d{2})/
const DAY_FRACTION = /^0?\.\d+$/
const MERIDIEM = /(am|pm)$/
const SLOT_SPLIT = /\s*(?:[-–—~/]|\b(?:to|till|until)\b)\s*/i
const NOON = "12:00"

const pad = (n: number) => String(n).padStart(2, "0")

const tidyClock = (raw: string): string =>
    raw.trim().toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/^(?:12 ?)?noon$/, "12:00 pm")
        .replace(/^(?:12 ?)?midnight$/, "12:00 am")
        .replace(/ ?([ap])\.? ?m\.?$/, " $1m")

export const parseClockText = (raw: string): string | null => {
    const iso = ISO_TIME.exec(raw)
    if (iso) return `${iso[1]}:${iso[2]}`

    const text = tidyClock(raw)
    if (DAY_FRACTION.test(text)) {
        const minutes = Math.round(Number(text) * 1440) % 1440
        return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
    }

    const match = CLOCK.exec(text)
    if (!match) return null
    let hours = Number(match[1])
    const minutes = Number(match[2] ?? "0")
    const meridiem = match[3]
    if (minutes > 59) return null
    if (meridiem) {
        if (hours < 1 || hours > 12) return null
        hours = (hours % 12) + (meridiem === "pm" ? 12 : 0)
    }
    if (hours === 24 && minutes === 0) hours = 0
    if (hours > 23) return null
    return `${pad(hours)}:${pad(minutes)}`
}

export const parseTimeSlot = (raw: string): { opensTime: string; cutoffTime: string } | null => {
    const parts = raw.split(SLOT_SPLIT).map(tidyClock).filter(Boolean)
    if (parts.length !== 2) return null
    const [first, second] = parts as [string, string]
    const opens = parseClockText(first)
    const closes = parseClockText(second)
    if (!opens || !closes) return null
    const firstHalf = MERIDIEM.exec(first)?.[1]
    const secondHalf = MERIDIEM.exec(second)?.[1]

    // "4 - 6 PM" opens at 4 PM; "9:30 - 6:30 PM" still opens in the morning.
    if (!firstHalf && secondHalf) {
        const borrowed = parseClockText(`${first} ${secondHalf}`)
        return { opensTime: borrowed && borrowed < closes ? borrowed : opens, cutoffTime: closes }
    }
    // "9:30 - 6:30" closes in the evening, not at dawn. A 24-hour "22:00 - 06:00" stays overnight.
    if (!secondHalf && closes < opens && (firstHalf || opens < NOON)) {
        const evening = parseClockText(`${second} pm`)
        if (evening && evening > opens) return { opensTime: opens, cutoffTime: evening }
    }
    return { opensTime: opens, cutoffTime: closes }
}

const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})/
const DAY_FIRST_DATE = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/
const NAMED_MONTH_DATE = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{4})$/
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

const validDateKey = (year: number, month: number, day: number): string | null => {
    const date = new Date(Date.UTC(year, month - 1, day))
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
    return `${year}-${pad(month)}-${pad(day)}`
}

const DATE_READERS: readonly ((text: string) => string | null)[] = [
    (text) => {
        const m = ISO_DATE.exec(text)
        return m ? validDateKey(Number(m[1]), Number(m[2]), Number(m[3])) : null
    },
    (text) => {
        const m = DAY_FIRST_DATE.exec(text)
        if (!m) return null
        const year = Number(m[3])
        return validDateKey(year < 100 ? 2000 + year : year, Number(m[2]), Number(m[1]))
    },
    (text) => {
        const m = NAMED_MONTH_DATE.exec(text)
        const month = m ? MONTHS.indexOf(m[2]!.slice(0, 3)) + 1 : 0
        return m && month ? validDateKey(Number(m[3]), month, Number(m[1])) : null
    },
]

export const parseDateText = (raw: string): string | null => {
    const text = raw.trim().toLowerCase().replace(/\s+/g, " ")
    if (!text) return null
    for (const read of DATE_READERS) {
        const key = read(text)
        if (key) return key
    }
    return null
}

export const parseDayCount = (raw: string, max: number): number | null => {
    const match = /^(\d{1,3})(?:\s*days?)?$/.exec(raw.trim().toLowerCase())
    if (!match) return null
    const days = Number(match[1])
    return days <= max ? days : null
}
