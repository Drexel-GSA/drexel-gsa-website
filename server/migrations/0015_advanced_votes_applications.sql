-- Integrated additive migration; preserve main 0001-0010.
-- Votes on board motions, and E-Board applications.
-- Secret ballots keep only who voted (motion_ballots.choice stays NULL) and a running count on the motion,
-- so nobody, including someone reading the database, can tell how a person voted.

CREATE TABLE motions (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('appointment', 'removal', 'advisor', 'amendment', 'budget', 'other')),
  title TEXT NOT NULL,
  details TEXT,
  refs TEXT,                                -- sections it concerns: "slug/anchor" separated by commas
  rule TEXT NOT NULL CHECK (rule IN ('majority', 'board_majority', 'two_thirds', 'unanimous')),
  secret INTEGER NOT NULL DEFAULT 0 CHECK (secret IN (0, 1)),
  subject_member_id INTEGER REFERENCES members (id),   -- a removal: the person in question (doesn't vote)
  application_id INTEGER,                   -- an appointment that came from an application
  appoint_name TEXT, appoint_email TEXT, appoint_department TEXT, appoint_title TEXT,
  eligible INTEGER NOT NULL DEFAULT 0,      -- how many could vote when it opened
  s_yes INTEGER NOT NULL DEFAULT 0, s_no INTEGER NOT NULL DEFAULT 0, s_abstain INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'withdrawn')),
  result TEXT CHECK (result IN ('passed', 'failed', 'tie')),
  result_reason TEXT,
  tiebreak TEXT CHECK (tiebreak IN ('passed', 'failed')),
  final_yes INTEGER, final_no INTEGER, final_abstain INTEGER,
  closes_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  closed_at TEXT
);
CREATE INDEX motions_status ON motions (status, closes_at);

-- Who may vote on a motion (fixed when it opens) and whether they have.
CREATE TABLE motion_ballots (
  motion_id INTEGER NOT NULL REFERENCES motions (id),
  member_id INTEGER NOT NULL REFERENCES members (id),
  choice TEXT CHECK (choice IN ('yes', 'no', 'abstain')),  -- NULL on secret ballots
  cast_at TEXT,
  PRIMARY KEY (motion_id, member_id)
);

CREATE TABLE applications (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE,
  program TEXT,
  department TEXT,
  second_choice TEXT,
  role_interest TEXT,
  answers TEXT,                 -- JSON: why, skills, hours, schedule, issue
  eligible_confirmed INTEGER NOT NULL DEFAULT 0,
  resume_key TEXT, resume_name TEXT, resume_type TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'invited', 'interviewed', 'nominated', 'accepted', 'declined', 'withdrawn')),
  interview_at TEXT,
  interviewers TEXT,
  scores TEXT,                  -- JSON: the six rubric areas, 1 to 3
  notes TEXT,
  motion_id INTEGER REFERENCES motions (id),
  member_id INTEGER REFERENCES members (id),
  decided_at TEXT,
  purged_at TEXT,               -- answers, notes, scores and resume deleted 30 days after a decision
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX applications_status ON applications (status, created_at);
