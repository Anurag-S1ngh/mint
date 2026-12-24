CREATE TABLE `events` (
	`id` text PRIMARY KEY,
	`source` text NOT NULL,
	`received_at` integer NOT NULL,
	`headers` text NOT NULL,
	`body` blob NOT NULL
);
