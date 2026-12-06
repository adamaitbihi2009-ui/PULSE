import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const collaboration = readFileSync(
  new URL("../supabase/migrations/20261205190000_learning_collaboration_core.sql", import.meta.url),
  "utf8",
);

test("activity events accept every type the triggers insert", () => {
  const match = collaboration.match(
    /CREATE TABLE public\.activity_events \([\s\S]*?event_type text NOT NULL CHECK \(event_type IN \(([^)]+)\)\)/,
  );
  assert.ok(match, "activity_events event_type check was not found");
  const allowed = match[1];
  for (const eventType of ["vote_cast", "peer_assessment_submitted", "course_created", "poll_opened", "evaluation_opened", "meeting_scheduled", "grade_released"]) {
    assert.match(allowed, new RegExp(`'${eventType}'`));
  }
});

test("base schema is archived and marked not for deployment", () => {
  const archived = readFileSync(
    new URL("../docs/archive/20261205000000_base_schema.sql", import.meta.url),
    "utf8",
  );
  assert.match(archived, /NOT FOR DEPLOYMENT/);
  assert.throws(() => readFileSync(
    new URL("../supabase/migrations/20261205000000_base_schema.sql", import.meta.url),
    "utf8",
  ));
});
