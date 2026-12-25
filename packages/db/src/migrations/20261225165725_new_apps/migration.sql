CREATE TABLE `new_apps` (
	`sandbox_id` text PRIMARY KEY,
	`app_id` text NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`secret` text NOT NULL,
	`code` text,
	`sent_at` integer NOT NULL,
	`guesses` integer DEFAULT 0 NOT NULL,
	`day` text NOT NULL,
	`codes` integer DEFAULT 1 NOT NULL,
	CONSTRAINT `fk_new_apps_sandbox_id_sandboxes_id_fk` FOREIGN KEY (`sandbox_id`) REFERENCES `sandboxes`(`id`)
);
