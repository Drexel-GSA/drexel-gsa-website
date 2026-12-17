-- Joining and leaving checklists. Admins edit the steps; each person's progress is kept in checklist_marks.
-- A step with `auto` set is also ticked when the portal can see it is done:
--   profile  = the shared part of the profile is complete     training = every required module is done
--   office   = joining: office access given / leaving: none left to take back
--   system:X = joining: access to X recorded / leaving: access to X marked removed (X as in the Access register)
CREATE TABLE checklist_steps (
  id          INTEGER PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('joining', 'leaving')),
  title       TEXT NOT NULL,
  detail      TEXT,
  owner       TEXT,
  departments TEXT,
  auto        TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  archived    INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
);

CREATE TABLE checklist_marks (
  member_id INTEGER NOT NULL REFERENCES members(id),
  step_id   INTEGER NOT NULL REFERENCES checklist_steps(id),
  state     TEXT NOT NULL CHECK (state IN ('done', 'skipped')),
  marked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  marked_by TEXT NOT NULL,
  PRIMARY KEY (member_id, step_id)
);

-- Starting steps, from the board's transition tracker, systems assessment and reference binder.
INSERT INTO checklist_steps (kind, sort, title, detail, owner, departments, auto) VALUES
  ('joining', 10, 'Meet the President or EVP', 'Go over the role, the department page and the first 30 days.', 'President or EVP', NULL, NULL),
  ('joining', 20, 'Finish the portal profile', 'Photo, position, department, program, degree and graduation.', 'New member', NULL, 'profile'),
  ('joining', 30, 'Read the handover from the last person in the role', 'Their transition notes, open projects and contacts.', 'New member', NULL, NULL),
  ('joining', 40, 'Add as an officer on DragonLink', NULL, 'President', NULL, 'system:DragonLink'),
  ('joining', 50, 'Add to the board team in Microsoft Teams', NULL, 'President or EVP', NULL, 'system:Microsoft Teams'),
  ('joining', 60, 'Share the department folder', 'SharePoint or OneDrive.', 'Department VP', NULL, 'system:SharePoint / OneDrive'),
  ('joining', 70, 'Set up office access, or mark it not needed', NULL, 'President or EVP', NULL, 'office'),
  ('joining', 80, 'Add to the SORC card contact list', NULL, 'VP of Finance', 'Executive,Finance', 'system:SORC credit card'),
  ('joining', 90, 'Finish the required training', NULL, 'New member', NULL, 'training'),
  ('joining', 100, 'Add bio and headshot to the public website', NULL, 'Communications', NULL, NULL),
  ('leaving', 10, 'Write handover notes for the next person', 'Open projects, contacts, files and what you wish you had known.', 'Departing member', NULL, NULL),
  ('leaving', 20, 'Move files from personal OneDrive into the GSA folder', NULL, 'Departing member', NULL, NULL),
  ('leaving', 30, 'Take back office cards, keys and codes', NULL, 'President or EVP', NULL, 'office'),
  ('leaving', 40, 'Remove from DragonLink', NULL, 'President', NULL, 'system:DragonLink'),
  ('leaving', 50, 'Remove from Microsoft Teams', NULL, 'President or EVP', NULL, 'system:Microsoft Teams'),
  ('leaving', 60, 'Remove from shared folders', NULL, 'Department VP', NULL, 'system:SharePoint / OneDrive'),
  ('leaving', 70, 'Remove from the SORC card contact list', NULL, 'VP of Finance', 'Executive,Finance', 'system:SORC credit card'),
  ('leaving', 80, 'Take off the public website', NULL, 'Communications', NULL, NULL),
  ('leaving', 90, 'Thank them at a board meeting', NULL, 'President', NULL, NULL);
