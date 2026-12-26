import { Router } from "express"
import { authenticate, requireRole } from "../../middleware/auth/auth.js"
import { holidayController } from "./holiday.controller.js"

export const holidayRouter = Router()
holidayRouter.use(authenticate)
// Everyone sees the holiday list on the Leave page; only Admin and PC change it.
holidayRouter.get("/", holidayController.list)
const manage = requireRole("ADMIN", "PC")
holidayRouter.get("/preview", manage, holidayController.preview)
holidayRouter.post("/bulk", manage, holidayController.createMany)
holidayRouter.post("/", manage, holidayController.create)
holidayRouter.patch("/:id", manage, holidayController.update)
holidayRouter.delete("/:id", manage, holidayController.remove)
