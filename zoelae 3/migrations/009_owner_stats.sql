-- 009 — what the owner's Stats page counts. Totals only: nothing here identifies a visitor.

-- How each work arrived: form (added by hand), folder (a folder of photographs),
-- sheet (spreadsheet import), cli (npm run import). Works from before this migration stay NULL.
ALTER TABLE artworks ADD COLUMN source TEXT;

-- When an account last used the site, at most once an hour. Sign-in alone undercounts, because a
-- session lasts a week.
ALTER TABLE users ADD COLUMN last_seen_at TEXT;

-- Page views per day and page. `visitors` counts distinct browsers that day, recognised by a hash
-- of address + browser with a salt that lives only in memory and changes every day; the hash itself
-- is never stored, so no visitor can be followed from one day to the next. Days are UTC.
CREATE TABLE page_views (
  day      TEXT    NOT NULL,          -- YYYY-MM-DD
  page     TEXT    NOT NULL,          -- front | app | privacy | terms | shared | all
  views    INTEGER NOT NULL DEFAULT 0,
  visitors INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, page)
);
