-- Inviting people to the portal. Nothing is sent from the portal: an admin copies the prepared email into
-- their own mail (usually from gsa@drexel.edu), then marks the people as invited here.
--   invited_at    = when an admin last marked them as sent the welcome email
--   first_seen_at = their first sign-in, so the invite page can show who hasn't come in yet
ALTER TABLE members ADD COLUMN invited_at TEXT;
ALTER TABLE members ADD COLUMN first_seen_at TEXT;

-- The joining checklist opens with the welcome email, ticked by itself once they're marked as invited.
INSERT INTO checklist_steps (kind, sort, title, detail, owner, departments, auto) VALUES
  ('joining', 5, 'Send the welcome email', 'Manage → Invite to the team: the link to the portal and how to sign in.', 'President or EVP', NULL, 'invited');
