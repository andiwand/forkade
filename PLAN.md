# Plan

## Done

- Lobby with doors, a computer, a wardrobe; accounts, invites, roles, accounts for children
- Ten realms, each with its own costume and drawing style, 40 games and two lobbies, bots, 2 to 8 players, teams and coop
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

## Next

- **Types in games** (next): `npm run check` reads the games in `games/` with `forkade.d.ts` too (today 363 complaints, nearly all
  because `[x, y, z]` counts as any list of numbers). Then `prelude.js` and `kits.js` in TypeScript, and games
  that may be written in TypeScript: the server removes the types before the sandbox. JavaScript stays fine.
- **Faster scripts**, when the numbers in the admin panel ask for it. Measured: compiled by V8 instead of read by QuickJS, the scripts
  of six games ran 1.8 to 8 times faster, and a whole step 1.4 to 7 times. V8 alone is no safe sandbox, so the process around it
  would have to be the wall. Games in another language would need a compiler on the server, and nobody could change them
  quickly in the browser any more.
- **Bank heist**: driving there, the safe, the getaway; all together, or robbers against police. Several people on one
  engine work in Where's the Fire.

1. A belt grid kit (from Spaghetti Factory) and a disguise kit (from Odd One Out), once a second game
   wants them
2. More realms, and characters that differ more than by their clothes (an animal, a ghost)
3. Persistence in a realm: `player.save` keeps a few values per game; a base like in Valheim needs a
   store for things too
4. Three ideas that were tried as prototypes and need a better rule first: thieves around a sleeping giant (how much
   to carry has to matter), a tower that one shows and another builds (builders stand still too long), and
   magnets that push each other off a platform (good timing has to pay)
5. Slow motion for everybody in a room: the engine needs a speed of time that changes softly
6. Show the difference between two versions in the editor, and go back to an old one with one click
7. Voice chat (WebRTC between the browsers, nearer is louder). Friends often have a call open anyway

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