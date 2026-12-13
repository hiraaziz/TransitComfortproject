-- TransitComfort database schema
-- Run this once in your Supabase project: Dashboard -> SQL Editor -> New query -> Run.

create table if not exists public.journeys (
    journey_id                uuid primary key,
    participant_id            text not null,

    -- Journey conditions reported at the start
    crowding                  smallint not null check (crowding between 0 and 10),
    noise                     smallint not null check (noise between 0 and 10),
    -- Legacy: 0-10 thermal-discomfort rating (journeys recorded before temperature was asked in degrees C)
    temperature               smallint check (temperature between 0 and 10),
    -- Air temperature in the train, degrees C
    temperature_c             smallint check (temperature_c between 10 and 35),
    seating                   text not null check (seating in ('seated', 'standing')),
    duration                  smallint not null check (duration between 30 and 60),

    -- Model predictions (0-10)
    weighted_prediction       double precision,
    fuzzy_prediction          double precision,
    equal_weighted_prediction double precision,

    -- Reported at the end of the journey
    actual_discomfort         double precision check (actual_discomfort between 0 and 10),
    conditions_changed        boolean,

    created_at                timestamptz not null default now(),
    completed_at              timestamptz,
    -- When created_at / completed_at were changed afterwards: the times the entry was actually recorded
    original_created_at       timestamptz,
    original_completed_at     timestamptz,

    -- Every journey has exactly one kind of temperature value
    constraint journeys_one_temperature check (num_nonnulls(temperature, temperature_c) = 1)
);

-- The app connects with the server-side secret key, which bypasses RLS.
-- Enabling RLS with no policies blocks access through the public (anon) key.
alter table public.journeys enable row level security;
