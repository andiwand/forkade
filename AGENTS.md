# Forkade: notes for agents

A browser party game. Minigames are single TypeScript files that run in a sandbox on the server. See
README.md for what it is, PLAN.md for what comes next.

## Layout

- `games/` the built-in games, the lobby, and `forkade.d.ts`: the API of a game. That file is the
  contract. People, the editor and Claude read it, so a change of the API starts there.
- `engine/` runs a game: `sandbox.ts` (QuickJS), `types.ts` (takes the types out of a script), `script/prelude.ts` (the objects a script sees),
  `script/kits.ts` (rules that games share; both run in the sandbox, so they import nothing and are checked against `games/forkade.d.ts`), `room.ts` (people, their steps, and what the script says), `things.ts` (things: how they change, fly and stick), `view.ts` (the world as players see it, and the snapshots), `shots.ts` (weapons), `actors.ts` (what it knows about each of them), `bots.ts` (their legs),
  `clean.ts` (checks what a script says about the world), `playtest.ts` (bots at
  full speed), `tale.ts` (what a match was like: who was ahead, when nothing happened), `lab.ts` (a match of the workshop: it keeps a tape of what came from outside, goes back, and takes other code; `trace.ts` and
  `script/lab.ts` say which line a script is at; `build.ts` turns what somebody builds by hand into a change of the script, and `origin.ts` finds out which
  numbers in it a thing hangs on), `room-process.ts` (the child process of a match).
- `shared/` is used by the server and the browser: physics, realms, models, looks, the protocol.
- `server/` accounts, games in git (`library.ts`), who may do what (`games.ts`), who is where
  (`hub.ts`), what they play together (`matches.ts`), the agent loop (`ai.ts`), the tools to write a game (`desk.ts`), the same tools for the Claude of a
  player over MCP (`mcp.ts`), what went wrong (`journal.ts`), HTTP (`main.ts`, and `admin.ts` for what only an admin may do).
- `tools/` `look.ts`: the real page in a browser without a window, with a clock and a connection of its own (`look-page.js`).
- `web/` Svelte 5 for the panels, three.js for the world (`web/src/game`).
- `website/` https://andiwand.github.io/forkade/, plain HTML and CSS. A push to main publishes it.
- `docs/making-games.md` the guide for people. The tests play the games in it. When the API changes,
  look at its section "What you can rely on" too.

## Commands

`npm run check` (types, also of the games), `npm test`, `npm run build`, `npm run playtest -- games/<name>.ts`,
`npm run format`. With `--seeds=12` the playtest compares that many matches.
`npm run look -- games/<name>.ts` takes pictures of a game that bots play, and `npm run look -- models dog sword` of models (`data/look/*/all.jpg`).
With `--texts` it says which texts lie over each other. Read the picture: you can't judge a game, a model or a texture that you have not seen. Do it before and after you change how something looks.
Run check and test before you call something done; playtest a game you changed.

## Rules

- **Games stay small.** What two games need belongs in a kit or the engine. But kits use only the
  public API, and a game can always do the same by itself: nothing is possible only for a kit.
- **The story comes first.** A game says in `story` what it is meant to be. Change that before the code, and read the two
  together after a playtest. A game without one gets it when you work on it. It never goes to a browser with the facts of a game.
- **The server decides.** A browser sends keys and gets what this player may see. Anonymous games must
  not leak who is a player: no names, teams, or ids in the snapshots.
- **A script is hostile.** It runs in QuickJS inside a child process with `--permission`, no
  environment and little memory. Everything that comes out of it is checked in `room.ts`, `things.ts`, `view.ts` and
  `manifest.ts` before it goes to a browser or the database. Text is shown as text, never as HTML.
- **Children.** What a child may see is decided on the server, in `games.forKids` and `hub.ts`: only
  the version that an admin published, only rating `everyone`, only phrases. A new route is closed for
  children unless it is let through in `main.ts`. New message types need the same thought.
- **Spectators with a link have no account** (`watch.ts`). They get only what `Watch.write` sends: it puts nicknames in place of
  names and takes out the ids of accounts. They have no character, so nothing with `only` reaches them. No script hears of
  them, and what they send never gets to a game.
- Movement (`stepChar`) runs in the browser and on the server and must give the same result in both.
- Node runs the TypeScript as it is: only syntax that can be erased, and imports end in `.ts`.
- Models look to -z at turn 0. Units are metres, seconds and degrees in games, radians inside.
- No asset files: models are built from shapes, sounds and music are synthesized. The only pictures are
  `games/pictures/`: one screenshot for the card of each built-in game.
- Every game has to work with keys, a gamepad and touch. Both read `controls` (`shared/devices.ts`), so a game
  never asks for a key by name in its texts.
- The database gets new columns through `Db.column`, so older data keeps working.
- The conversation with Claude is only ever appended to. Editing it breaks thinking and the cache.
- Each version keeps the conversation that led to it (`talks`), and names whose ideas are in it
  (`Idea-By` in git). Who can't open a draft gets neither its jobs nor its ideas (`visible` in `hub.ts`).
- Input steps are counted on across rooms, and carry the id of the character they are meant for. Never
  start the count again: the server ignores old numbers, and the player would stand still.
- A realm changes how people look, never who they are: face and colours stay, and a ghost stays a ghost
  (`COSTUMES` in `look.ts`; for now players and bots are only people, see `PLAYABLE` there; what animals and ghosts have of their own is drawn in `web/src/game/kinds.ts`).
  Drawing styles (`style.ts`) can be turned off, so nothing in a game may depend on them.
- With the same seed and the same input a match always goes the same way. The workshop lives on it: nothing in a room may ask the
  clock or `Math.random` for what a player can see. A match of the workshop is only for its owner, and saves nothing.
- What a person has said or typed never gets into the journal, only mistakes.
- What an admin can set counts without a restart, and wins over the environment (`Db.config`).
- Games from the repository (`sync.ts`) pass a playtest first, never replace what was changed on the
  server, and reach children only after an admin has published them.
- Nobody's Claude login or subscription passes through this server. Players connect their own Claude with a key of
  ours (`keys`, only the hash is kept), with the rights of that person, and never as a child. A wish of a player
  reaches the Claude of a dev only after that dev has let it through (`Ai.pass`).
- Never print a session, an invite, an access key, a reset link, the setup code or the Claude key, and never send the key to a browser.
- Plain technical English.