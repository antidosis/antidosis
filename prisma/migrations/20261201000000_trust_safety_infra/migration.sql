-- Trust & safety infrastructure: report reputation points, resolution audit,
-- email logging, IP blocks.

ALTER TABLE "profiles" ADD COLUMN "report_score" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "reports"
  ADD COLUMN "resolved_by" TEXT,
  ADD COLUMN "resolved_at" TIMESTAMP(3),
  ADD COLUMN "resolution_note" TEXT;

CREATE TABLE "email_logs" (
  "id" TEXT NOT NULL,
  "to" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "template" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'sent',
  "error" TEXT,
  "resend_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "email_logs_created_at_idx" ON "email_logs"("created_at");
CREATE INDEX "email_logs_template_created_at_idx" ON "email_logs"("template", "created_at");

CREATE TABLE "ip_blocks" (
  "id" TEXT NOT NULL,
  "ip" TEXT NOT NULL,
  "reason" TEXT,
  "account_id" TEXT,
  "blocked_by" TEXT,
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ip_blocks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ip_blocks_ip_key" ON "ip_blocks"("ip");
