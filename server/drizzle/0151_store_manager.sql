-- Who decides the leave of everyone who works at a store, whatever their department.
ALTER TABLE `Store` ADD `managerId` varchar(191);
--> statement-breakpoint
ALTER TABLE `Store` ADD CONSTRAINT `Store_managerId_User_id_fk` FOREIGN KEY (`managerId`) REFERENCES `User`(`id`) ON DELETE set null ON UPDATE no action;
