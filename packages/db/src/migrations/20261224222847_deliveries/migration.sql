CREATE TABLE `apps` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`secret` text NOT NULL,
	`added_at` integer NOT NULL,
	`failing_since` integer,
	`paused_at` integer,
	`next_probe_at` integer,
	`send_limit` integer DEFAULT 6 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `attempts` (
	`event_id` text NOT NULL,
	`app_id` text NOT NULL,
	`number` integer NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`http_status` integer,
	`error` text,
	`reply` text,
	CONSTRAINT `attempts_pk` PRIMARY KEY(`event_id`, `app_id`, `number`)
);
--> statement-breakpoint
CREATE TABLE `deliveries` (
	`event_id` text NOT NULL,
	`app_id` text NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`due_at` integer NOT NULL,
	`claimed_until` integer,
	`last_attempt_at` integer,
	`last_failed_at` integer,
	`delivered_at` integer,
	`retried_early` integer DEFAULT false NOT NULL,
	CONSTRAINT `deliveries_pk` PRIMARY KEY(`event_id`, `app_id`),
	CONSTRAINT `fk_deliveries_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`),
	CONSTRAINT `fk_deliveries_app_id_apps_id_fk` FOREIGN KEY (`app_id`) REFERENCES `apps`(`id`)
);
--> statement-breakpoint
ALTER TABLE `events` ADD `deliveries_created_at` integer;--> statement-breakpoint
CREATE INDEX `deliveries_waiting` ON `deliveries` (`app_id`,`due_at`) WHERE "deliveries"."status" = 'waiting';--> statement-breakpoint
CREATE INDEX `events_without_deliveries` ON `events` (`received_at`) WHERE "events"."verified_at" is not null and "events"."deliveries_created_at" is null;