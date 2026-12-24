-- A label can carry an icon, and a to-do can carry labels.
ALTER TABLE `Tag` ADD `icon` varchar(32);--> statement-breakpoint
CREATE TABLE `TodoTag` (
	`id` varchar(191) NOT NULL,
	`todoId` varchar(191) NOT NULL,
	`tagId` varchar(191) NOT NULL,
	`createdAt` datetime NOT NULL,
	CONSTRAINT `TodoTag_id` PRIMARY KEY(`id`),
	CONSTRAINT `TodoTag_todoId_tagId_key` UNIQUE(`todoId`,`tagId`),
	CONSTRAINT `TodoTag_todoId_Todo_id_fk` FOREIGN KEY (`todoId`) REFERENCES `Todo`(`id`) ON DELETE cascade ON UPDATE no action,
	CONSTRAINT `TodoTag_tagId_Tag_id_fk` FOREIGN KEY (`tagId`) REFERENCES `Tag`(`id`) ON DELETE cascade ON UPDATE no action
);--> statement-breakpoint
CREATE INDEX `TodoTag_tagId_idx` ON `TodoTag` (`tagId`);
