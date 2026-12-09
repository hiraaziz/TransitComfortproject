-- Migration: temperature is now asked in degrees C instead of as a 0-10 discomfort rating.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> Run.
-- Existing rows keep their 0-10 rating in `temperature`; new journeys store degrees C in `temperature_c`.

alter table public.journeys
    alter column temperature drop not null;

alter table public.journeys
    add column if not exists temperature_c smallint check (temperature_c between 10 and 35);

alter table public.journeys
    add constraint journeys_one_temperature check (num_nonnulls(temperature, temperature_c) = 1);
