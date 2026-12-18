-- A cover picture for each training (a lesson file). Without one, the portal draws cover art.
ALTER TABLE training_modules ADD COLUMN cover INTEGER;

-- Show the newer kinds of block in the worked example, if nobody has edited it yet.
UPDATE training_modules SET draft = '[
  {"id":"b1","type":"heading","text":"Welcome to the board portal"},
  {"id":"b2","type":"text","text":"The portal is the board''s shared home: the **Team**, the **Calendar**, **Departments**, **Resources** and this **Training** page.\n\nEverything here is for the board only. Nothing in it appears on the public website."},
  {"id":"b2b","type":"callout","tone":"fact","title":"Private by default","text":"Phone numbers, birthdays and dietary needs are seen only by the person and portal admins."},
  {"id":"b3","type":"letter","from":"Example: a note from your predecessor","text":"Fill in your profile in the first week. It is how the rest of the board learns who you are, and it ticks the first step of your joining checklist."},
  {"id":"b3b","type":"steps","title":"Your first week on the board","steps":[{"title":"Sign in","text":"Use your Drexel email. The portal knows you from the board roster."},{"title":"Fill in your profile","text":"Add a headshot, your program and a short bio. A fun fact is optional, but the board loves them."},{"title":"Start your training","text":"Required training for your position counts toward your joining checklist."},{"title":"Check the calendar","text":"Board meetings and deadlines are all there."}]},
  {"id":"b4","type":"cards","cards":[{"front":"Team","back":"Everyone on the board, with photos. Click a face for their details."},{"front":"Calendar","back":"Board meetings, deadlines and events in one place."},{"front":"Training","back":"Short lessons for your position. Required ones count toward your joining checklist."}]},
  {"id":"b4b","type":"sort","prompt":"Who can see it? Put each detail in the right group.","groups":["The whole board","Only you and admins"],"items":[{"text":"Your headshot","group":0},{"text":"Your phone number","group":1},{"text":"Your program","group":0},{"text":"Your birthday","group":1},{"text":"Your fun fact","group":0},{"text":"Your dietary needs","group":1}]},
  {"id":"b5","type":"scenario","prompt":"A student outside the board asks you for a board member''s phone number. What do you do?","choices":[{"text":"Look it up in the portal and send it","outcome":"Phone numbers are private details. Only the person and portal admins can see them, and they are not to be passed on.","good":false},{"text":"Offer to pass their message on instead","outcome":"Right. The board member can decide whether to reply.","good":true}]},
  {"id":"b6","type":"quiz","question":"Who can see your phone number and birthday in the portal?","choices":["Everyone on the board","You and portal admins","Anyone with the link"],"correct":[1],"why":"These are private details. Only you and portal admins see them."},
  {"id":"b7","type":"task","text":"Open your profile on the Team page and add your photo.","url":"/portal/#team"}
]'
WHERE slug = 'getting-around-the-portal' AND updated_at IS NULL;
