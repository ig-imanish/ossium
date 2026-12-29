CREATE TABLE "featured_project_booking" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"tier" text NOT NULL,
	"slot_key" text NOT NULL,
	"status" text NOT NULL,
	"project_name" text NOT NULL,
	"category" text NOT NULL,
	"project_url" text NOT NULL,
	"description" text NOT NULL,
	"logo_url" text,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"dodo_checkout_session_id" text,
	"dodo_payment_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	CONSTRAINT "featured_project_booking_dodo_checkout_session_id_unique" UNIQUE("dodo_checkout_session_id"),
	CONSTRAINT "featured_project_booking_dodo_payment_id_unique" UNIQUE("dodo_payment_id")
);
--> statement-breakpoint
CREATE INDEX "featured_project_booking_tier_status_expiry_idx" ON "featured_project_booking" USING btree ("tier","status","expires_at");--> statement-breakpoint
CREATE INDEX "featured_project_booking_status_expiry_idx" ON "featured_project_booking" USING btree ("status","expires_at");