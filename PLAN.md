# Plan

## Done

- Lobby with doors, a computer, a wardrobe; accounts, invites, roles, accounts for children
- Fourteen realms, each with its own costume and drawing style, 61 games and two lobbies, bots, 2 to 8 players, teams and coop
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
- A story behind each game, a pause for everybody, the game as an app on the home screen
- The workshop: a game plays beside its code. New code goes on from the same moment, one goes back to any moment and plays on from
  there, stops at a line, and sees each line of a step with its values. Claude changes the same text at the same time
- Mistakes at their line, a console, and a journal of what went wrong in real matches, for the makers, the admin and Claude

## Next

In this order:

1. **Build the world by hand, in the workshop.** Time stands still, and one points at a thing, moves, turns or copies it, while Claude
   does the rest: "a village around this well". Each thing knows which line of the script made it (the stack at `game.spawn`), so
   moving it changes the numbers on that line, and the world stays what the script says. Easy when the place is written there as
   numbers. A thing that comes from a loop or from `scatter` has no numbers of its own: then the choice is to move all of them, or to
   write this one out. Needed: a free camera, handles for moving and turning that also work with a finger, snapping to the ground and to a grid, undo
   through the editor, a palette of models with pictures. What one points at goes along with a wish to Claude.
2. **One's own hits at once.** An axe blow shows after 65 ms without any delay in the network, and after 200 ms with a ping of 150.
   The browser could begin the swing, the shot and the sound itself, and the server still decides what was hit.
3. **A few games that really grip.** Bun Fight, One More Night and Last Circle first: bots that are hard to beat, a match that gets harder,
   and a reason to play again.
4. **Go through the sounds**, one after the other, by ear.
5. **Weak laptops and phones**: measure the frame rate, first of a big crowd at night in One More Night.
6. **More for the workshop**:
   - a debug view: the bodies of things, touch areas, ways and goals of the bots, and what each hook costs
   - tests in the game: `tests: { 'a cake counts'(t) { ... } }` with players to steer and time to skip, run with every save
   - suggestions to tap for tablets and phones, and pickers for a colour, a model, a sound and a place
   - the documentation of the API as a search beside the code
   - a workshop for two people
   - going back faster late in a match: at 180 s it takes 5.6 s, because the match is replayed twice
7. **Faster scripts**, when the numbers in the admin panel ask for it. Measured: compiled by V8 instead of read by QuickJS, the scripts
   of six games ran 1.8 to 8 times faster, and a whole step 1.4 to 7 times. V8 alone is no safe sandbox, so the process around it
   would have to be the wall. Games in another language would need a compiler on the server, and nobody could change them
   quickly in the browser any more.

Later, when something asks for it:

- A belt grid kit (from Spaghetti Factory) and a disguise kit (from Odd One Out), once a second game
   wants them
- Persistence in a realm: `player.save` keeps a few values per game; a base like in Valheim needs a
   store for things too
- Voice chat (WebRTC between the browsers, nearer is louder). Friends often have a call open anyway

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