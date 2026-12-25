CREATE TABLE `replay_events` (
	`replay_id` text NOT NULL,
	`app_id` text NOT NULL,
	`event_id` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`started_at` integer,
	CONSTRAINT `replay_events_pk` PRIMARY KEY(`replay_id`, `app_id`, `event_id`),
	CONSTRAINT `fk_replay_events_replay_id_replays_id_fk` FOREIGN KEY (`replay_id`) REFERENCES `replays`(`id`),
	CONSTRAINT `fk_replay_events_app_id_apps_id_fk` FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`),
	CONSTRAINT `fk_replay_events_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`)
);
--> statement-breakpoint
CREATE TABLE `replays` (
	`id` text PRIMARY KEY,
	`choice` text NOT NULL,
	`created_at` integer NOT NULL,
	`stopped_at` integer
);
--> statement-breakpoint
ALTER TABLE `apps` ADD `replay_next_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `attempts` ADD `replay_id` text;--> statement-breakpoint
ALTER TABLE `deliveries` ADD `replay_id` text;--> statement-breakpoint
ALTER TABLE `deliveries` ADD `attempts_before` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `replay_events_by_status` ON `replay_events` (`app_id`,`status`,`started_at`);