# Forkade

A party game in the browser for 2 to 8 friends. You walk around a lobby as your own character, step
through a door, and play a minigame. Every minigame is one small JavaScript file: open it, change it,
fork it, or tell the computer in the lobby what you want and Claude writes it while you play.

## The games

| Game | Realm | What it is |
| --- | --- | --- |
| Bad Manners | a dining hall without walls | Bow, shove, and throw the furniture. Rudeness has a price. |
| Odd One Out | a sunny town | Behave like the townspeople, or a hunter finds you. |
| Wet Paint | a gallery | Paint yourself like the wall, and hold still. |
| One Bullet | a rooftop at night | Two teams, one bullet each. Pick it up again. |
| Last Light | a dark forest | Keep the fire alive, until somebody doesn't want to share it. |
| Spaghetti Factory | a toy factory from above | Two teams lay belts from the hoppers to the pot. You can turn the belts of the others. |
| Longship | a ship at sea | Row, bail and patch together, all the way home. |
| Last Circle | a meadow | A small battle royale, made almost only of kits. |

Bots fill the empty places, so each of them also works alone.

## Run it

With Docker:

```sh
docker compose up -d --build
docker compose logs forkade   # shows the setup code for the first account, the admin
```

Then open http://localhost:8080. Everything that must be kept is in `./data`.

Without Docker (Node 24 or newer, and git):

```sh
npm ci
npm run build
npm start                     # http://127.0.0.1:8090
```

To work on it, use `npm run dev` for the server and `npm run dev:web` for the page.

### The computer in the lobby

It needs a Claude API key on the server; everything else works without one.

- With Docker: `ANTHROPIC_API_KEY=...` in `.env` next to `compose.yaml`.
- On your own machine: `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`

An admin sets who may use it and how many dollars a day it may spend (devs and 10 $ at first).

| Variable | Meaning |
| --- | --- |
| `PORT`, `HOST` | where the server listens (8090 on 127.0.0.1; in Docker 8080 on all addresses) |
| `FORKADE_DATA` | the folder for accounts and games (`./data`) |
| `FORKADE_TRUST_PROXY=1` | behind a reverse proxy with HTTPS |
| `FORKADE_MODEL`, `FORKADE_EFFORT` | the model (`claude-opus-5-6`) and its effort (`medium`) |
| `FORKADE_AI_BUDGET` | dollars a day, until an admin sets it in the game |

## People

Everybody builds a character in the wardrobe: shape, face, hair, outfit, hat, back and colours.
Accounts are by invite link, from the admin panel.

- **Users** play, look at the code and make their own drafts.
- **Devs** also change games, make them a beta, and use the computer.
- **Admins** also publish games, invite people and set the budget.
- **Children** see only games for everyone, in the version that an admin has published. They say
  phrases instead of using the chat, and have no code and no computer.

## Make a game

```js
defineGame({
  name: 'Star Rush',
  about: 'Touch the most stars.',
  realm: 'plaza',
  rating: 'everyone',
  duration: 60,
  use: [collect({ model: 'star', count: 8, area: 12 }), bounds({ radius: 20 })],
});
```

That is a whole game, with bots. **[Make a game](docs/making-games.md)** goes on from there: a game step
by step, the realms and kits, and what you can rely on today. Every name of the API is in
[games/forkade.d.ts](games/forkade.d.ts), and the editor in the browser completes it while you type.

## History and ideas

Every save is a commit and a tag (`longship/v3`) in the git repository `data/games`, with who made it
and what it was forked from. *History* on a game shows its versions, and the conversation with Claude
that led to each of them.

Everybody but children can watch while Claude works, and suggest something. Who may use the computer
takes an idea or declines it. A taken idea goes to Claude, and its author is named in the version.

## Settings

Esc, then *Settings*: glow, shadows, sharpness, smooth edges, camera shake and the volume. They are kept
in the browser.
