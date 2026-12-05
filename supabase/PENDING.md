# Pending DB migrations (apply together, last)

Not applied yet, by request. Apply once when all features are done.

- `migrations/0002_feedback.sql`: `feedback` table for "Did this work?" (Yes / Somewhat / No).
  Until applied, `/api/feedback` must fail soft (return 503, UI hides the buttons).

Add new items here instead of applying them one at a time.
