import { describe, expect, it } from "vitest"
import { fitsInName, fullDepartmentName, shortDepartmentName } from "./departmentName.js"

describe("department names", () => {
    it("joins the store on, and leaves a company-wide department alone", () => {
        expect(fullDepartmentName("Sales", "Rohru")).toBe("Sales · Rohru")
        expect(fullDepartmentName("HR", null)).toBe("HR")
    })

    it("puts a sub-department after its department, and reads its own name back", () => {
        expect(fullDepartmentName("Gold", "Rohru", "Sales")).toBe("Sales › Gold · Rohru")
        expect(fullDepartmentName("Payroll", null, "HR")).toBe("HR › Payroll")
        expect(shortDepartmentName("Sales › Gold · Rohru", "Rohru")).toBe("Gold")
    })

    it("leaves room for the longest store name", () => {
        expect(fitsInName("Gold", "Sales")).toBe(true)
        expect(fitsInName("G".repeat(60), "S".repeat(60))).toBe(false)
        const own = "G".repeat(50)
        expect(fullDepartmentName(own, "R".repeat(80), "S".repeat(55)).length).toBeLessThanOrEqual(191)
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
