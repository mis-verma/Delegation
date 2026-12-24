import { describe, expect, it } from "vitest"
import { fullDepartmentName, shortDepartmentName } from "./departmentName.js"

describe("department names", () => {
    it("joins the store on, and leaves a company-wide department alone", () => {
        expect(fullDepartmentName("Sales", "Rohru")).toBe("Sales · Rohru")
        expect(fullDepartmentName("HR", null)).toBe("HR")
    })

    it("takes the store out of every way it was typed", () => {
        for (const typed of ["Accounts – Rohru", "Accounts-Rohru", "Rohru - Accounts", "Accounts (Rohru)", "accounts · rohru", "Rohru Accounts"]) {
            expect(shortDepartmentName(typed, "Rohru").toLowerCase()).toBe("accounts")
        }
    })

    it("keeps a name that only looks like the store", () => {
        expect(shortDepartmentName("Rohru", "Rohru")).toBe("Rohru")
        expect(shortDepartmentName("Rohrupur Sales", "Rohru")).toBe("Rohrupur Sales")
        expect(shortDepartmentName("Accounts – Rohru", null)).toBe("Accounts – Rohru")
        expect(shortDepartmentName("Sales (A) - Rohru", "Rohru")).toBe("Sales (A)")
    })
})
