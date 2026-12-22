import { describe, expect, it } from "vitest"
import { MAX_PARALLEL_SCORE_WINDOWS, withScoreSlot } from "./scoreSlots.js"

describe("withScoreSlot", () => {
    it("shares one limit across callers and finishes every job", async () => {
        let running = 0
        let peak = 0
        const job = async (n: number) => {
            running += 1
            peak = Math.max(peak, running)
            await new Promise((resolve) => setTimeout(resolve, 2))
            running -= 1
            return n
        }
        const person = () => Promise.all(Array.from({ length: 10 }, (_, i) => withScoreSlot(() => job(i))))
        const results = await Promise.all([person(), person(), person()])
        for (const r of results) expect(r).toEqual(Array.from({ length: 10 }, (_, i) => i))
        expect(peak).toBe(MAX_PARALLEL_SCORE_WINDOWS)
    })

    it("frees every slot when jobs fail", async () => {
        const failing = Array.from({ length: MAX_PARALLEL_SCORE_WINDOWS * 2 }, () => withScoreSlot(async () => { throw new Error("boom") }))
        const settled = await Promise.allSettled(failing)
        expect(settled.every((s) => s.status === "rejected")).toBe(true)
        await expect(withScoreSlot(async () => "ok")).resolves.toBe("ok")
    })
})
