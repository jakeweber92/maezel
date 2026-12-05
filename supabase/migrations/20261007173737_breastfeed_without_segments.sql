-- A breastfeed is one row per baby in feeds, the same whether it was timed or entered by hand:
-- when the baby started, when they ended (null while the feed is going), and the time spent
-- paused. While paused, paused_since says since when. The stopwatch shows
--   (ended_at, or paused_since, or now) - started_at - paused_seconds.
-- That replaces the breast_segments table (one row per start/pause).

ALTER TABLE "public"."feeds"
  ADD COLUMN "started_at"     timestamp with time zone,
  ADD COLUMN "ended_at"       timestamp with time zone,
  ADD COLUMN "paused_seconds" integer,
  ADD COLUMN "paused_since"   timestamp with time zone;

ALTER TABLE "public"."feeds"
  ADD CONSTRAINT "feeds_paused_seconds_check" CHECK ((paused_seconds IS NULL) OR (paused_seconds >= 0));

-- A breastfeed running right now: turn each baby's segments into one feed row. The time between
-- their first start and their latest moment (the open segment's start, or the last pause) that no
-- segment covers was spent paused.
INSERT INTO "public"."feeds" (session_id, child_id, started_at, paused_seconds, paused_since)
SELECT
  segments.session_id,
  segments.child_id,
  segments.first_started_at,
  greatest(0, round(extract(epoch FROM coalesce(segments.open_started_at, segments.last_ended_at) - segments.first_started_at)
                    - segments.closed_seconds))::integer,
  CASE WHEN segments.open_started_at IS NULL THEN segments.last_ended_at END
FROM (
  SELECT
    segment.session_id,
    segment.child_id,
    min(segment.started_at) AS first_started_at,
    max(segment.started_at) FILTER (WHERE segment.ended_at IS NULL) AS open_started_at,
    max(segment.ended_at) AS last_ended_at,
    coalesce(sum(extract(epoch FROM segment.ended_at - segment.started_at)) FILTER (WHERE segment.ended_at IS NOT NULL), 0)
      AS closed_seconds
  FROM "public"."breast_segments" segment
  JOIN "public"."sessions" session ON session.id = segment.session_id AND session.status = 'running'
  GROUP BY segment.session_id, segment.child_id
) segments;

-- Finished breastfeeds: keep when each baby started and ended, from their segments (or from the
-- entry's time and the minutes, if there are none). Any time between the two beyond their minutes
-- was spent paused.
UPDATE "public"."feeds" feed
SET
  started_at = times.started_at,
  ended_at = times.ended_at,
  paused_seconds = greatest(0, round(extract(epoch FROM times.ended_at - times.started_at)) - feed.minutes * 60)::integer
FROM (
  SELECT
    finished.id AS feed_id,
    coalesce(min(segment.started_at), session.at) AS started_at,
    coalesce(max(segment.ended_at), session.at + make_interval(mins => finished.minutes)) AS ended_at
  FROM "public"."feeds" finished
  JOIN "public"."sessions" session
    ON session.id = finished.session_id AND session.kind = 'breast' AND session.status = 'done'
  LEFT JOIN "public"."breast_segments" segment
    ON segment.session_id = finished.session_id AND segment.child_id = finished.child_id
  WHERE finished.minutes IS NOT NULL
  GROUP BY finished.id, session.at, finished.minutes
) times
WHERE times.feed_id = feed.id;

DROP TABLE "public"."breast_segments";
