CREATE TABLE "on_poynt"."social_account" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"username" text,
	"display_name" text,
	"profile_picture_url" text,
	"followers_count" integer,
	"access_token" text NOT NULL,
	"token_expires_at" timestamp,
	"status" text DEFAULT 'active' NOT NULL,
	"last_error" text,
	"last_synced_at" timestamp,
	"connected_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "on_poynt"."social_post" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"provider" text NOT NULL,
	"provider_post_id" text NOT NULL,
	"caption" text,
	"media_type" text,
	"media_product_type" text,
	"media_url" text,
	"thumbnail_url" text,
	"permalink" text,
	"posted_at" timestamp,
	"like_count" integer,
	"comments_count" integer,
	"insights" jsonb,
	"fetched_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "on_poynt"."social_account" ADD CONSTRAINT "social_account_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "on_poynt"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "on_poynt"."social_account" ADD CONSTRAINT "social_account_connected_by_user_id_user_id_fk" FOREIGN KEY ("connected_by_user_id") REFERENCES "on_poynt"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "on_poynt"."social_post" ADD CONSTRAINT "social_post_account_id_social_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "on_poynt"."social_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "on_poynt"."social_post" ADD CONSTRAINT "social_post_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "on_poynt"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "social_account_workspace_idx" ON "on_poynt"."social_account" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "social_account_workspace_provider_account_uq" ON "on_poynt"."social_account" USING btree ("workspace_id","provider","provider_account_id");--> statement-breakpoint
CREATE INDEX "social_account_provider_account_idx" ON "on_poynt"."social_account" USING btree ("provider","provider_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "social_post_account_provider_post_uq" ON "on_poynt"."social_post" USING btree ("account_id","provider_post_id");--> statement-breakpoint
CREATE INDEX "social_post_workspace_posted_idx" ON "on_poynt"."social_post" USING btree ("workspace_id","posted_at");