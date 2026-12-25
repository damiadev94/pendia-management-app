CREATE TABLE `inbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`raw_text` text NOT NULL,
	`created_at` integer NOT NULL,
	`processed_at` integer,
	`task_id` integer,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "inbox_text_ok" CHECK(length(trim("inbox"."raw_text")) > 0)
);
--> statement-breakpoint
CREATE INDEX `inbox_pending_idx` ON `inbox` (`processed_at`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`status` text DEFAULT 'activo' NOT NULL,
	`name` text NOT NULL,
	`purpose` text,
	`notes` text DEFAULT '' NOT NULL,
	`due_date` text,
	`estimated_minutes` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT "projects_type_ok" CHECK("projects"."type" in ('trabajo','propio','estudio')),
	CONSTRAINT "projects_status_ok" CHECK("projects"."status" in ('activo','pausado','terminado')),
	CONSTRAINT "projects_name_ok" CHECK(length(trim("projects"."name")) > 0),
	CONSTRAINT "projects_minutes_ok" CHECK("projects"."estimated_minutes" is null or "projects"."estimated_minutes" > 0)
);
--> statement-breakpoint
CREATE INDEX `projects_status_idx` ON `projects` (`status`,`type`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY DEFAULT 1 NOT NULL,
	`daily_capacity_minutes` integer DEFAULT 360 NOT NULL,
	`capture_shortcut` text DEFAULT 'Control+Alt+Space' NOT NULL,
	CONSTRAINT "settings_single_row" CHECK("settings"."id" = 1),
	CONSTRAINT "settings_capacity_ok" CHECK("settings"."daily_capacity_minutes" between 30 and 1440)
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer,
	`title` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`estimated_minutes` integer,
	`due_date` text,
	`planned_for` text,
	`is_top` integer DEFAULT false NOT NULL,
	`done_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "tasks_title_ok" CHECK(length(trim("tasks"."title")) > 0),
	CONSTRAINT "tasks_minutes_ok" CHECK("tasks"."estimated_minutes" is null or "tasks"."estimated_minutes" > 0),
	CONSTRAINT "tasks_top_has_day" CHECK("tasks"."is_top" = 0 or "tasks"."planned_for" is not null)
);
--> statement-breakpoint
CREATE INDEX `tasks_project_idx` ON `tasks` (`project_id`,`done_at`,`position`);--> statement-breakpoint
CREATE INDEX `tasks_planned_idx` ON `tasks` (`planned_for`);