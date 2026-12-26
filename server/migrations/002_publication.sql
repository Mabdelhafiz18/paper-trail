-- Existing URLs and publication dates survive the upgrade.
ALTER TABLE posts ALTER COLUMN tags DROP DEFAULT;
ALTER TABLE posts ALTER COLUMN tags TYPE text[]
  USING array_remove(string_to_array(coalesce(tags, ''), ','), '');
ALTER TABLE posts
  ALTER COLUMN author SET DEFAULT 'Paper Trail',
  ALTER COLUMN tags SET DEFAULT '{}',
  ALTER COLUMN tags SET NOT NULL,
  ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  ADD COLUMN status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  ADD COLUMN published_at timestamptz,
  ADD COLUMN reading_minutes integer NOT NULL DEFAULT 1 CHECK (reading_minutes > 0);
UPDATE posts SET published_at = created_at,
  reading_minutes = greatest(1, round(cardinality(regexp_split_to_array(trim(body), '\s+')) / 200.0));
ALTER TABLE posts ADD CONSTRAINT posts_publication_date CHECK (
  (status='published') = (published_at IS NOT NULL)
);
CREATE INDEX posts_public_feed ON posts (published_at DESC, id DESC) WHERE status='published';
DROP INDEX IF EXISTS posts_created_at_idx;
