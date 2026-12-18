-- Starter training modules, drawn from recurring GSA needs (SORC card handling, purchasing,
-- DragonLink event forms, website publishing, privacy). Edit or deactivate them in the portal.
INSERT INTO training_modules (slug, title, description, required, sort) VALUES
  ('sorc-card', 'SORC credit card checkout and return', 'Checkout, receipts and the return deadline. Late returns cost $25 per day.', 1, 10),
  ('purchasing', 'Purchase requests and receipts', 'PR/PO steps, quotes, and submitting receipts to the VP of Finance.', 1, 20),
  ('dragonlink-events', 'DragonLink event submission', 'Submitting event forms, RSVPs and check-in on DragonLink.', 1, 30),
  ('website-publishing', 'Publishing on the GSA website', 'Publishing events and updates in Sanity Studio (see EDITORIAL_WORKFLOW.md).', 0, 40),
  ('privacy-basics', 'Student privacy basics', 'What never goes on the website, in public folders or in group chats.', 1, 50);

