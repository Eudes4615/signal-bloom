# Signal Bloom: checklist

## Done and verified locally
- [x] 21 daily grids, each with exactly one solution (brute-force checked).
- [x] Server-side route replay, score validation and server-measured time.
- [x] Daily leaderboard, one spark per player per day.
- [x] Daily streak, "Post as a comment" button, first-game hint.
- [x] Type check, lint, unit tests and build pass.

## Before submitting
- [ ] Set `PINNED_PUZZLE_NUMBER` to `null` in `src/shared/puzzle.ts` (test mode pins grid 001).
- [ ] Upload with `npx devvit upload`. Do **not** publish the app.
- [ ] Create the public demo subreddit (< 200 members) and a public demo post.
- [ ] Submit the app listing link and the demo post link on Devpost.
