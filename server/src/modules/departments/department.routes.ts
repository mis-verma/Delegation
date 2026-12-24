import { authenticate , requireRole } from "../../middleware/auth/auth.js";
import { departmentController } from "./department.controller.js";
import { Router } from "express";

export const departmentRouter = Router()

departmentRouter.use(authenticate)

departmentRouter.get("/", departmentController.list)
departmentRouter.get("/with-active-head", departmentController.withActiveHead)
departmentRouter.get("/:id" , departmentController.getOne)

departmentRouter.post("/", requireRole("ADMIN", "PC"), departmentController.create)
departmentRouter.post("/:id/occupations", requireRole("ADMIN", "PC"), departmentController.addOccupation)
departmentRouter.patch("/:id", requireRole("ADMIN", "PC"), departmentController.update)
departmentRouter.delete("/:id", requireRole("ADMIN"), departmentController.remove)

