/**
 * One score window runs about ten queries at once, and Home asks for dozens of windows. Without a shared
 * limit a few people opening Home together overflow the database queue and unrelated requests fail too.
 * Never take a slot while already holding one: nested waits could block each other for good.
 */
export const MAX_PARALLEL_SCORE_WINDOWS = 4

let active = 0
const waiting: (() => void)[] = []

const acquire = async (): Promise<void> => {
    if (active < MAX_PARALLEL_SCORE_WINDOWS) {
        active += 1
        return
    }
    await new Promise<void>((resolve) => waiting.push(resolve))
}

const release = () => {
    const next = waiting.shift()
    if (next) next()
    else active -= 1
}

export const withScoreSlot = async <T>(job: () => Promise<T>): Promise<T> => {
    await acquire()
    try {
        return await job()
    } finally {
        release()
    }
}
