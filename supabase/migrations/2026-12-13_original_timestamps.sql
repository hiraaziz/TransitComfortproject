-- Migration: keep the original timestamps when created_at / completed_at are changed afterwards.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> Run.
-- created_at / completed_at hold the journey's (possibly rescheduled) times; the original_* columns keep the
-- times at which the entry was actually recorded. They are null for entries whose times were never changed.

alter table public.journeys
    add column if not exists original_created_at   timestamptz,
    add column if not exists original_completed_at timestamptz;
