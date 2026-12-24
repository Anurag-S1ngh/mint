CREATE TABLE `app_sources` (
	`source` text NOT NULL,
	`app_id` text NOT NULL,
	`chosen_at` integer NOT NULL,
	CONSTRAINT `app_sources_pk` PRIMARY KEY(`source`, `app_id`),
	CONSTRAINT `fk_app_sources_app_id_apps_id_fk` FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`)
);
