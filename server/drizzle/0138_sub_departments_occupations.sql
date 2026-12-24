-- A department can sit inside another one, one level deep: Store, department, sub-department.
ALTER TABLE `Department` ADD `parentId` varchar(191);--> statement-breakpoint
ALTER TABLE `Department` ADD CONSTRAINT `Department_parentId_Department_id_fk` FOREIGN KEY (`parentId`) REFERENCES `Department`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- The occupations of a department, and the one each person has.
CREATE TABLE `Occupation` (
	`id` varchar(191) NOT NULL,
	`departmentId` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`createdAt` datetime NOT NULL,
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `Occupation_id` PRIMARY KEY(`id`),
	CONSTRAINT `Occupation_departmentId_name_key` UNIQUE(`departmentId`,`name`),
	CONSTRAINT `Occupation_departmentId_Department_id_fk` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE cascade ON UPDATE no action
);--> statement-breakpoint
ALTER TABLE `User` ADD `occupationId` varchar(191);--> statement-breakpoint
ALTER TABLE `User` ADD CONSTRAINT `User_occupationId_Occupation_id_fk` FOREIGN KEY (`occupationId`) REFERENCES `Occupation`(`id`) ON DELETE set null ON UPDATE no action;
