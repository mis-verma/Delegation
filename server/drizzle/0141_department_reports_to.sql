-- A department can report to another one in any store: that head approves its checklists, and its score counts there.
ALTER TABLE `Department` ADD `reportsToId` varchar(191);--> statement-breakpoint
ALTER TABLE `Department` ADD CONSTRAINT `Department_reportsToId_Department_id_fk` FOREIGN KEY (`reportsToId`) REFERENCES `Department`(`id`) ON DELETE no action ON UPDATE no action;
