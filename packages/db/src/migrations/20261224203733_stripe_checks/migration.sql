ALTER TABLE `events` ADD `event_id` text;--> statement-breakpoint
ALTER TABLE `events` ADD `verified_at` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `held_reason` text;--> statement-breakpoint
ALTER TABLE `events` ADD `duplicates` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `events_verified_once` ON `events` (`source`,`event_id`) WHERE "events"."verified_at" is not null;