import { describe, expect, it, vi } from "vitest"
import type { Role } from "../db/schema/core.js"

vi.mock("../config/db.js", () => ({ db: {} }))

const { NO_SCOPE_ID, resolveReportScope } = await import("./reportScope.js")

describe("resolveReportScope", () => {
    const asked = { departmentId: "sales", storeId: "theog" }
    const scopeOf = (role: Role, departmentId?: string, storeId?: string) => resolveReportScope({ sub: "u", role, departmentId, storeId }, asked)

    it("gives the org desk what it asked for", () => {
        expect(scopeOf("ADMIN")).toEqual(asked)
        expect(scopeOf("PC", "accounts")).toEqual(asked)
    })

    it("holds both kinds of head to their own department, whatever they ask for", () => {
        expect(scopeOf("MANAGER", "accounts", "solan")).toEqual({ departmentId: "accounts" })
        expect(scopeOf("SENIOR", "accounts", "solan")).toEqual({ departmentId: "accounts" })
    })

    it("lets a senior with no department cover their store, and shows nothing when nothing is set", () => {
        expect(scopeOf("SENIOR", undefined, "solan")).toEqual({ storeId: "solan" })
        expect(scopeOf("SENIOR")).toEqual({ storeId: NO_SCOPE_ID })
        expect(scopeOf("MANAGER", undefined, "solan")).toEqual({ departmentId: NO_SCOPE_ID })
    })
})
