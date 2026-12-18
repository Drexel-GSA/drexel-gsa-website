-- Training you can build in the portal: lessons made of blocks (text, video, files, quizzes,
-- scenarios, flashcards), drafts kept apart from what the board sees, and who each one is for.

-- The lesson the board sees, and unpublished edits to it. Both are JSON lists of blocks.
ALTER TABLE training_modules ADD COLUMN blocks TEXT;
ALTER TABLE training_modules ADD COLUMN draft TEXT;
-- Comma-separated departments, or NULL for everyone.
ALTER TABLE training_modules ADD COLUMN departments TEXT;
ALTER TABLE training_modules ADD COLUMN due_on TEXT;
ALTER TABLE training_modules ADD COLUMN minutes INTEGER;
ALTER TABLE training_modules ADD COLUMN pass_score INTEGER NOT NULL DEFAULT 80 CHECK (pass_score BETWEEN 0 AND 100);
-- Each publish adds one. Completions from before redo_from no longer count (the rules changed).
ALTER TABLE training_modules ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE training_modules ADD COLUMN redo_from INTEGER NOT NULL DEFAULT 1;
-- NULL while a new training is still a draft only admins can see.
ALTER TABLE training_modules ADD COLUMN published_at TEXT;
ALTER TABLE training_modules ADD COLUMN updated_at TEXT;
UPDATE training_modules SET published_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');

ALTER TABLE training_completions ADD COLUMN version INTEGER NOT NULL DEFAULT 1;

-- Every quiz try, so admins can see where people get stuck.
CREATE TABLE training_attempts (
  id         INTEGER PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id),
  module_id  INTEGER NOT NULL REFERENCES training_modules(id),
  version    INTEGER NOT NULL,
  score      INTEGER NOT NULL,
  passed     INTEGER NOT NULL CHECK (passed IN (0, 1)),
  at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX training_attempts_member ON training_attempts (member_id, module_id);

-- Files used in lessons (PDFs, slides, pictures). The bytes live in R2 under `key`.
CREATE TABLE training_files (
  id          INTEGER PRIMARY KEY,
  module_id   INTEGER NOT NULL REFERENCES training_modules(id),
  key         TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,
  size        INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX training_files_module ON training_files (module_id);

-- A worked example that shows every kind of block. It is a draft: only admins see it until someone publishes it.
INSERT INTO training_modules (slug, title, description, required, active, sort, minutes, pass_score, draft, departments) VALUES (
  'getting-around-the-portal',
  'Getting around the board portal',
  'Where things live in the portal, and who can see what. A worked example of every kind of block.',
  0, 1, 5, 6, 100,
  '[
    {"id":"b1","type":"heading","text":"Welcome to the board portal"},
    {"id":"b2","type":"text","text":"The portal is the board''s shared home: the **Team**, the **Calendar**, **Departments**, **Resources** and this **Training** page.\n\nEverything here is for the board only. Nothing in it appears on the public website."},
    {"id":"b3","type":"letter","from":"Example: a note from your predecessor","text":"Fill in your profile in the first week. It is how the rest of the board learns who you are, and it ticks the first step of your joining checklist."},
    {"id":"b4","type":"cards","cards":[{"front":"Team","back":"Everyone on the board, with photos. Click a face for their details."},{"front":"Calendar","back":"Board meetings, deadlines and events in one place."},{"front":"Training","back":"Short lessons for your position. Required ones count toward your joining checklist."}]},
    {"id":"b5","type":"scenario","prompt":"A student outside the board asks you for a board member''s phone number. What do you do?","choices":[{"text":"Look it up in the portal and send it","outcome":"Phone numbers are private details. Only the person and portal admins can see them, and they are not to be passed on.","good":false},{"text":"Offer to pass their message on instead","outcome":"Right. The board member can decide whether to reply.","good":true}]},
    {"id":"b6","type":"quiz","question":"Who can see your phone number and birthday in the portal?","choices":["Everyone on the board","You and portal admins","Anyone with the link"],"correct":[1],"why":"These are private details. Only you and portal admins see them."},
    {"id":"b7","type":"task","text":"Open your profile on the Team page and add your photo.","url":"/portal/#team"}
  ]',
  NULL
);
