-- Birthdays are no longer collected: the column and anything in it are removed.
ALTER TABLE member_profiles DROP COLUMN dob;

-- The worked example: personal details are optional, and birthdays aren't mentioned.
UPDATE training_modules SET
  draft = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(draft,
    '"title":"Private by default","text":"Phone numbers, birthdays and dietary needs are seen only by the person and portal admins."',
    '"title":"Optional, and private","text":"You never have to share personal details. A phone number, dietary needs, shirt size and co-op plans are all optional. If you add them, only you and portal admins can see them."'),
    '{"text":"Your birthday","group":1}', '{"text":"Your shirt size","group":1}'),
    'Who can see your phone number and birthday in the portal?', 'If you choose to add your phone number, who can see it?'),
    'These are private details. Only you and portal admins see them.', 'Personal details are optional. If you add them, only you and portal admins see them.'),
    'Phone numbers are private details. Only the person and portal admins can see them, and they are not to be passed on.', 'A phone number is a private detail, and adding one is optional. Only the person and portal admins can see it, and it is not to be passed on.'),
  blocks = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(blocks,
    '"title":"Private by default","text":"Phone numbers, birthdays and dietary needs are seen only by the person and portal admins."',
    '"title":"Optional, and private","text":"You never have to share personal details. A phone number, dietary needs, shirt size and co-op plans are all optional. If you add them, only you and portal admins can see them."'),
    '{"text":"Your birthday","group":1}', '{"text":"Your shirt size","group":1}'),
    'Who can see your phone number and birthday in the portal?', 'If you choose to add your phone number, who can see it?'),
    'These are private details. Only you and portal admins see them.', 'Personal details are optional. If you add them, only you and portal admins see them.'),
    'Phone numbers are private details. Only the person and portal admins can see them, and they are not to be passed on.', 'A phone number is a private detail, and adding one is optional. Only the person and portal admins can see it, and it is not to be passed on.')
WHERE slug = 'getting-around-the-portal';

-- Where each person is in a training, so they can pick up where they left off on any device.
CREATE TABLE training_progress (
  member_id  INTEGER NOT NULL REFERENCES members(id),
  module_id  INTEGER NOT NULL REFERENCES training_modules(id),
  version    INTEGER NOT NULL,
  state      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (member_id, module_id)
);
