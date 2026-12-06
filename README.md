# Signal Bloom

**A daily mirror puzzle for Reddit.** Every day, everyone gets the same grid. Flip the glass mirrors to bend a beam of light from the source to three receivers, climb the daily leaderboard, and add a spark to your subreddit's shared constellation.

Built with Devvit Web (React + Hono + Redis) for the *Reddit's Game of the Day* hackathon.

## How to play

1. Open the post and tap **Open the network**.
2. Tap a mirror to flip it between `/` and `\`. The beam leaves the source **towards the right**.
3. Tap **Launch the signal**. The beam is drawn and stops where it hits a block, leaves the grid or loops. Touching a mirror switches the beam off, so you must launch again.
4. Light all three receivers (✦) to solve the grid.

Ranking: fewest rotations first, then fastest time. Each grid has a "par" (the minimum number of rotations). Hit it to earn the **PERFECT** badge.

## What makes it a daily game

- **One grid per day**, the same for every player, picked deterministically from the UTC date.
- **21 hand-checked grids** (8×8 and 9×9, 9 to 12 mirrors each). Each grid has **exactly one solution**, verified by brute force. From grid 004 on, some mirrors are used twice by the same beam.
- **Daily leaderboard** (Redis sorted set per day) with your rank and your best result kept.
- **Shared constellation:** each player adds one spark per day to the subreddit's constellation.
- **Daily streak:** play on consecutive days to build a streak, shown above the board and in your profile.
- **Share:** *Copy my result*, or *Post as a comment* to publish your result under the post (once per day).
- **Gentle onboarding:** first-time players get a one-line hint instead of a wall of instructions.

## Fairness

- The server replays the submitted mirror configuration and rejects any route that does not solve the grid.
- Impossible scores are rejected (fewer rotations than the grid allows, or the wrong parity).
- Solve time is measured by the server, starting from the first mirror touched, not reported by the client.
- Unit tests cover the solver, the daily selection and the score validation (`npm run test:unit`).

## Project layout

- `src/shared/puzzle.ts`: grid format, beam simulator, solver, daily selection, rotation validation. Contains the 21 grids.
- `src/server/routes/api.ts`: `/api/init`, `/api/start`, `/api/submit`, Redis storage.
- `src/client/game.tsx`: board, beam rendering, timer, result card, leaderboard, profile.
- `tools/generate-puzzles.ts`: deterministic grid generator (`npm run generate:puzzles`).

## Develop and test

Requires Node.js 24+ and a Reddit account.

```bash
npm install
npm run test:types   # typecheck
npm run lint
npm run test:unit    # solver, grids, score validation
npm run build
npx devvit login
npx devvit upload    # uploads the app (do not publish)
npm run dev          # playtest on your test subreddit
```

To create the daily post, open the subreddit menu and choose **Create a Signal Bloom post** (moderators only).

## Testing instructions for judges

1. Open the demo post, then tap **Open the network**.
2. Flip mirrors and tap **Launch the signal** to see the beam.
3. Solve the grid to see your result card, then open **Leaderboard** and **Profile**.
4. **Replay** resets the grid and keeps your best result of the day.

## AI assistance

Development was done with AI assistance (Claude). The puzzle generator, solver and server-side checks are ordinary code covered by unit tests, and every grid is verified to have a single valid solution.
