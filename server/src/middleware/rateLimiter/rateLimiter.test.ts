import express from "express"
import request from "supertest"
import { describe, expect, it } from "vitest"
import { createApiReadLimiter, createApiSaveLimiter } from "./rateLimiter.js"

const buildApp = () => {
    const app = express()
    app.use(createApiReadLimiter())
    app.use(createApiSaveLimiter())
    app.use((_req, res) => { res.json({ success: true }) })
    return app
}

const ANONYMOUS_LIMIT = 600

describe("API limits", () => {
    it("still accepts a save after the reads ran out, and says how long to wait", async () => {
        const server = buildApp().listen(0)
        try {
            for (let sent = 0; sent < ANONYMOUS_LIMIT; sent += 50) {
                await Promise.all(Array.from({ length: 50 }, () => request(server).get("/runs")))
            }
            const read = await request(server).get("/runs")
            expect(read.status).toBe(429)
            expect(Number(read.headers["retry-after"])).toBeGreaterThan(0)
            expect((await request(server).patch("/runs/1/verify")).status).toBe(200)
        } finally {
            server.close()
        }
    })
})
