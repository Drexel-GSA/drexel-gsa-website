-- Meetings on the board calendar: board (executives), department (that department's VP) or one-on-one, with a Teams link.
ALTER TABLE advanced_deadlines ADD COLUMN meeting_type TEXT CHECK (meeting_type IS NULL OR meeting_type IN ('board', 'department', 'individual'));
ALTER TABLE advanced_deadlines ADD COLUMN meeting_url TEXT;
-- Existing meetings: whole-board ones become board meetings, the rest department meetings.
UPDATE advanced_deadlines SET meeting_type = CASE WHEN department IS NULL THEN 'board' ELSE 'department' END WHERE kind = 'meeting';
