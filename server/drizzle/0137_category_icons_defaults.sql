-- A ticket category can carry its own icon, and new categories start from defaults the whole organization shares.
ALTER TABLE `Category` ADD `icon` varchar(32);--> statement-breakpoint
ALTER TABLE `Settings` ADD `categoryDepartmentId` varchar(191);--> statement-breakpoint
ALTER TABLE `Settings` ADD `categoryPriority` enum('LOW','MEDIUM','HIGH','CRITICAL');--> statement-breakpoint
ALTER TABLE `Settings` ADD `categoryTatHours` float;--> statement-breakpoint
ALTER TABLE `Settings` ADD `categoryHeadWhenBlank` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `Settings` ADD CONSTRAINT `Settings_categoryDepartmentId_Department_id_fk` FOREIGN KEY (`categoryDepartmentId`) REFERENCES `Department`(`id`) ON DELETE set null ON UPDATE no action;
