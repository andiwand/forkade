# Plan

## Done

- Lobby with doors, a computer, a wardrobe; accounts, invites, roles, accounts for children
- Fourteen realms, each with its own costume and drawing style, 46 games and two lobbies, bots, 2 to 8 players, teams and coop
- Kits, own models, sounds, cameras, screen drawing and raw input for games
- Editor in the browser, forks, versions as git tags, playtests before every save
- Claude as a game maker: new games, changes, mixes of up to three
- Sounds and music from synthesizers, chat
- The conversation behind each version, watching Claude work, ideas from everybody
- Settings for the graphics
- Games from a git repository while the server runs, and all settings of the admin without a restart
- How long a game takes, measured with bots and then with real matches
- Archery, a balloon ride and more in the lobby
- Phones, tablets and gamepads: what each game is good for, buttons on the touch screen, who plays on what
- Proposing a game: everybody sees its card, rules and settings, and joins before it begins
- Several lobbies, and an admin says who may go where
- Arcade machines in the lobby with small 2D games and their best scores
- Pets and horses of one's own
- Players connect their own Claude over MCP
- Things that one carries are solid while they lie there, furniture that slides along walls, mirrors, tunes for the jukebox
- A Ferris wheel and a forest with squirrels and birds in the lobby
- Votes for the next game, and game nights with one score over several games, also with the same two teams all night
- Teams or everybody for themselves, in most of the games
- Links for spectators without an account, and players who only watch for a while
- Games without an end say so on their card, and their score can be the time
- What the server has to do, for the admin: processor, memory, disk and what each game uses, and limits for the games
- Games in TypeScript, checked against the API; plain JavaScript still works
- Animals, a dragon and a ghost to play as, switched off for now (`PLAYABLE` in `shared/look.ts`): players and bots are people
- Slow motion for everybody in a room
- What changed between two versions, and going back to an old one

## Next

- **Faster scripts**, when the numbers in the admin panel ask for it. Measured: compiled by V8 instead of read by QuickJS, the scripts
  of six games ran 1.8 to 8 times faster, and a whole step 1.4 to 7 times. V8 alone is no safe sandbox, so the process around it
  would have to be the wall. Games in another language would need a compiler on the server, and nobody could change them
  quickly in the browser any more.

- **Better tools for those who make games.** Today an error of a match only reaches the log of the server, `console.log` of a
  match goes nowhere, and a playtest answers with plain text. In this order, the first ones help most for the least work:
  1. Errors at their line: the report of a playtest marks the lines in the editor, with the message right there and a click that
     goes to it. The place is known already (`game.ts:12:5`), only nobody uses it. The same for Claude: the line and its text.
  2. A console next to the game for whoever may change it: `console.log` and errors live, each with its line, equal ones
     counted instead of repeated. Only for them, because a log may tell who is a player in an anonymous game.
  3. "Try it" from the editor: one's own unsaved text in a match with bots, restarted with each save, back to the code with one key.
  4. A debug view in that match: the bodies of things, touch areas, ways and goals of the bots, `tag` and `data` of what one points at;
     pause, one step, slower; time per step for each hook, so that one sees what is expensive. And `game.debug(place, text)`.
  5. Tests in the game: `tests: { 'a cake counts'(t) { ... } }` with players to steer, time to skip and `t.expect`. They run with
     every save and in `npm run playtest`. A playtest that went wrong can be played again with the same seed, and watched.
  6. Suggestions to tap, for tablets and phones: a bar over the keyboard with what fits at the cursor, by grammar, by the names
     that exist there and by type, as in the prototype *Tap Python*. TypeScript in the editor knows all of this already, so it
     needs no grammar of our own. Then gaps that one can fill in snippets (a thing, a rule, a kit), and pickers for a colour,
     a model with its picture, a sound that plays, and a place that one points at in the world.
  7. Small ones: the documentation of the API as a search beside the code, "What is wrong here?" for Claude with the error and
     the lines around it, and a game in one's own editor with `npm run dev` that reloads with each change.

1. A belt grid kit (from Spaghetti Factory) and a disguise kit (from Odd One Out), once a second game
   wants them
2. Persistence in a realm: `player.save` keeps a few values per game; a base like in Valheim needs a
   store for things too
3. Voice chat (WebRTC between the browsers, nearer is louder). Friends often have a call open anyway

## Decisions

- **One script per game, on the server.** Cheating is hard, and a game needs no network code.
- **One process per game**, so games use all cores, and one that hangs or crashes takes no other with it. No threads: they
  would share memory with code that players wrote.
- **No engine in Rust or C++.** 55 to 90 % of the time of a step is the script of the game in its sandbox, which that would not
  make faster, and the browser needs the same physics.
- **Own physics, no Rapier.** Boxes, cylinders and capsules are enough, and the same small step runs
  in the browser for prediction.
- **Messages API with an own loop**, no hosted agent and no Claude Code: the only tools are reading and
  writing games and playtesting, and they need this server's sandbox.
- **Git for games, SQLite for people.** The library can be cloned and pushed with plain git.
- **Paint is per body part**, not a texture: it is cheap to send and easy to compare for bots.