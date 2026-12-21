# TAKESHI BOT AGENT GUIDE

This file is the single source of truth for agents and contributors who need fast, reliable project context.

Use it as the primary documentation for:

- architecture and runtime flow
- command authoring rules
- configuration and persistence rules
- service boundaries
- supported hosting context
- AI-agent operating rules and local skills

For installation walkthroughs and end-user tutorials, see `README.md`.

## PROJECT_OVERVIEW

**Takeshi Bot** is a modular WhatsApp bot framework built on the Baileys ecosystem.

Core principles:

- file-oriented command architecture instead of giant switch/case handlers
- clear separation of permissions by folder
- simple JSON persistence
- reusable services and middleware
- code optimized for readability and maintenance

Permission model:

- `src/commands/owner` → bot owner features
- `src/commands/admin` → group administration features
- `src/commands/member` → features available to regular members

The project philosophy is simple: code for humans first.

## ARCHITECTURE

Main runtime flow:

1. `index.js` or `src/index.js` boots the bot.
2. `src/connection.js` opens the WhatsApp connection, loads auth state, handles pairing, and reconnects when needed.
3. `src/loader.js` registers listeners and wraps event execution with safe error handling.
4. `src/middlewares/onMesssagesUpsert.js` receives messages, filters stale events, handles muted users and participant events, and injects common functions.
5. `src/utils/dynamicCommand.js` validates prefix, permission, group state, and dispatches the selected command.
6. `src/services/*` and `src/utils/*` provide integrations, media processing, database access, and helpers.

High-value architectural notes:

- the bot stores its WhatsApp auth state in `assets/auth/baileys/`
- TIMEOUT_IN_MILLISECONDS_BY_EVENT throttles event handling to reduce spam-ban risk
- `badMacHandler` is part of the self-healing strategy for session issues
- `loadCommonFunctions.js` is the main injection layer for command helpers

## CORE_FILES

| Path | Responsibility |
| --- | --- |
| `index.js` | Root entrypoint for hosts that expect a root `index.js`. |
| `src/index.js` | Main source entrypoint. |
| `src/config.js` | Core runtime configuration, tokens, directories, flags, and platform settings. |
| `src/connection.js` | WhatsApp socket setup, pairing, session persistence, reconnection logic. |
| `src/loader.js` | Event registration and safe wrapper logic. |
| `src/middlewares/onMesssagesUpsert.js` | Main inbound message processing pipeline. |
| `src/middlewares/customMiddleware.js` | Official extension point for custom global logic. |
| `src/utils/dynamicCommand.js` | Prefix validation, permission enforcement, and command dispatch. |
| `src/utils/loadCommonFunctions.js` | Injected helper functions used by command handlers. |
| `src/utils/database.js` | Safe access layer for JSON persistence. |
| `src/@types/index.d.ts` | Typing and documentation for command and middleware props. |
| `src/services/spider-x-api.js` | Spider X integration for downloads, AI, Pinterest, Brat, and related endpoints. |
| `src/services/sticker.js` | Sticker processing and EXIF handling. |
| `src/services/textSticker.js` | Local (ffmpeg `drawtext`) text stickers for `ttp`/`attp`/`brat`/`bratvid`; used when there is no Spider X token or the API fails. Fonts are searched in `FONT_CANDIDATES` (Android `/system/fonts` first; override with `BOT_STICKER_FONT` or `assets/fonts/sticker.ttf`). |
| `src/menu.js` | The whole text menu comes from `MENU_CATEGORIES` (`["command args", "short description"]` items): `/menu` index, `/menu <category>`, `/menu completo` and `/buscar` all read it. `src/test/menuAndGames.test.js` fails if a user-facing command is missing from it or an item points to a command that does not exist. |
| `src/services/ffmpeg.js` | Media conversion and audio/video processing. |

## COMMAND_GUIDE

Command template:

```javascript
import { PREFIX } from "../../config.js";
import { InvalidParameterError } from "../../errors/index.js";

export default {
  name: "command",
  description: "What it does",
  commands: ["alias1", "alias2"],
  usage: `${PREFIX}command <args>`,
  handle: async ({ sendReply, args }) => {
    if (!args[0]) throw new InvalidParameterError("Missing arguments!");
    await sendReply("Success!");
  },
};
```

Command authoring rules:

- always use injected helpers from `handle()` before introducing new low-level logic
- never manually enforce owner/admin/member permission inside the command if folder placement already defines it
- use `src/errors/` custom errors for automatic user-facing responses
- keep commands focused and readable
- prefer existing helpers and services over duplicating code
- if a command needs persistence, go through `src/utils/database.js`
- `args` is split by `|`, `/` and `\` (not spaces); for free text or "second word" parsing use `fullArgs`
- when adding a user-facing command, add it to `MENU_CATEGORIES` in `src/menu.js` (the menu integrity test enforces it) and keep aliases unique across all commands
- in-memory game state goes through `src/utils/games.js` (`startGame`/`getGame`/`endGame`, 5-minute idle expiry); game content lives in `src/data/`
- economy changes go through `src/utils/economy.js` (atomic `updateWallets`); timed rewards use `claimTimedReward` (respects jail); marriages are stored with `saveMarriage`/`removeMarriage` in `database.js` and pending proposals live in `src/utils/marriage.js`

## TYPING_AND_MIDDLEWARE

Typing lives in `src/@types/index.d.ts`.

Important interfaces:

- `CommandHandleProps`
- `CustomMiddlewareProps`

Useful `handle()` capabilities:

- media flags: `isImage`, `isVideo`, `isAudio`, `isSticker`
- send helpers: `sendReply()`, `sendSuccessReply()`, `sendReact()`, `sendImageFromURL()`, `sendStickerFromFile()`
- download helpers: `downloadImage()`, `downloadVideo()`, `downloadAudio()`, `downloadSticker()`
- context values: `args`, `fullArgs`, `fullMessage`, `remoteJid`, `replyText`, `userLid`

Interactive buttons: use `src/utils/buttons.js` (`quickReply`, `listButton`, `urlButton`,
`copyButton`, `sendButtons`). A tapped button returns its `id`, which the bot parses as a
typed message, so ids are commands (e.g. `/ping`). The menu's button panel is defined by
`MENU_SECTIONS` / `menuButtons()` in `src/menu.js`. Buttons do not render on WhatsApp
Business, so never send information only inside a buttons message.

Custom global logic should go into `src/middlewares/customMiddleware.js`.

Use it for:

- custom logs
- extra validations
- automatic reactions
- per-group behavior
- custom participant hooks

Do not modify core middleware flow unless there is a real architectural need.

## DATA_RULES

The bot uses JSON files in `database/` for persistence.

Important files:

| File | Role |
| --- | --- |
| `config.json` | runtime values such as tokens and mutable settings |
| `prefix-groups.json` | custom prefixes per group |
| `auto-responder.json` | trigger/answer entries |
| `muted.json` | muted users by group |
| `inactive-groups.json` | groups where the bot is disabled |
| `group-restrictions.json` | restrictions by message type |

Mandatory rule:

- **never** read these files directly with `fs.readFileSync` inside commands
- always use `src/utils/database.js`

This keeps persistence behavior consistent and avoids duplicated parsing logic.

## ANTI_PAYMENT

Two entry points punish a payment message:

- direct: the bot reads a payment message live in the group (`messageHandler`)
- quoted: a member replies to a payment message, and the ORIGINAL author is
  removed, never the one who quoted (`handleQuotedPaymentRestriction`)

The quoted path is forgeable — `contextInfo.participant` and `quotedMessage` come
from the client — so it is gated by `src/utils/messageEnvelopeRegistry.js`, an
in-memory record of every group message envelope the bot received.

Deliberate rule: **only a message the bot actually read as a payment corroborates
a quote.** A message whose content was never decrypted does NOT corroborate.

| Recorded state | Quote outcome |
| --- | --- |
| `payment` (bot read a payment) | corroborated → punishes |
| `other` (readable, not payment) | contradicted → never punishes |
| `unreadable` (never decrypted) | not corroborated → never punishes |
| not recorded at all | not corroborated → never punishes |

An undecryptable message is indistinguishable from an ordinary message lost to a
Signal session failure, so it is never treated as evidence: acting on it removes
innocent members. The failure mode is always conservative — when in doubt, do not
punish. Do not punish based on undecryptable messages without a new signal that
actually proves payment content.

## SERVICES

### Spider X API

`src/services/spider-x-api.js` powers:

- downloads from TikTok, YouTube, Instagram, Facebook, Pinterest
- AI endpoints such as Gemini, GPT-5 Mini, Flux
- sticker endpoints such as `attp`, `ttp`, and `brat`
- utility endpoints used by several commands

It depends on `SPIDER_API_TOKEN`, which can come from:

- `src/config.js`
- runtime database config through `/set-spider-api-token`

### Free fallbacks (no token)

`src/services/free-api.js` provides free alternatives used by `spider-x-api.js`
through `withFreeFallback()`: without a Spider X token the free path is used; with a
token, Spider X is tried first and the free path only runs if it fails.

- downloads, `play` and YouTube search → local `yt-dlp` binary (`YT_DLP_PATH` env
  overrides the path); files go to `assets/temp` and are deleted after 10 minutes
- text AI (gemini, gpt-5-mini, deepseek) → Pollinations.AI text endpoints
- image AI (flux, ia-sticker) → Pollinations.AI image URL
- tts → Google Translate TTS (single voice)

Not covered (still need Spider X): attp, ttp, brat, bratvid, canvas, pinterest,
removebg, transcrever, to-gif, welcome/exit images.

### BrasilAPI (public data lookups)

`src/services/brasil-api.js` wraps https://brasilapi.com.br (free, no key) for the
commands in `src/commands/member/consultas/` (cnpj, ddd, banco, feriados, isbn,
dominio, taxas). Only public data. Do not add lookups of personal data about private
individuals (CPF, name, phone, address): that is out of scope for this bot.

### Media Services

`src/services/ffmpeg.js` handles media conversion, including audio normalization and voice-note friendly formats.

`src/services/sticker.js` handles:

- static sticker processing
- animated sticker workflows
- EXIF metadata
- WebP packaging

## STACK

Runtime and dependency snapshot is in the root `package.json`

Project-level scripts:

- `npm start`
- `npm run diagnostico` → `scripts/diagnose.mjs`: config, clock, auth files, duplicate
  processes, tools, database, whether the Baileys patches are applied, and a summary of
  `assets/temp/wa-logs.txt` (real decrypt failures only)
- `npm run debug` → starts with `BOT_DEBUG=1`: logs every raw message stanza as it arrives
  from WhatsApp ("📥 chegou do WhatsApp", before Baileys), the offline catch-up start/end
  counts, every `messages.upsert` (before any bot filter) and Baileys warnings/errors on screen
- `npm run start:24h` → `scripts/start-24h.sh`, restarts the bot when it exits (hosts without systemd)
- `scripts/install-vps.sh` → one-command VPS install (clone/update keeping config.js and
  database/, asks bot name and OWNER_LID, pairs, then runs setup-vps.sh)
- `bash scripts/setup-vps.sh` → installs Node 22, ffmpeg and yt-dlp on Ubuntu/Debian and
  creates the `scarlett-bot` systemd service (only enabled after the first pairing)
- `npm test`
- `npm run test:all`
- `npm run patch:baileys`

## BAILEYS_PATCHES

`node_modules/` is not committed (see `.gitignore`). The project ships local changes to
the Baileys build output through `scripts/patch-baileys.mjs`, which `postinstall` reapplies
on every `npm install`.

Patched files, all marked with `// Alterado por: Dev Gui` on the first line:

| File | Purpose |
| --- | --- |
| `lib/Socket/messages-send.js` | Adds the `biz` / `native_flow` binary nodes and normalizes `listMessage.listType`, without which WhatsApp silently drops buttons and lists. |
| `lib/Utils/messages.js` | Builds `interactiveMessage` from `buttons`, `interactiveButtons`, `cards` and `sections`, plus the legacy `buttonsMessage` / `listMessage` fallbacks. |
| `lib/Types/Message.d.ts` | Type declarations for the options above. Types only, no runtime effect. |
| `lib/Socket/messages-recv.js` | Receive-side fixes (optional, see below): acks WhatsApp's `<status>` stanzas when the installed Baileys lacks the `CB:status` handler (added upstream in 7.0.1), and runs the `server_sync` app-state resync in the background so the notification ack is not held. |
| `lib/Socket/socket.js` | Receive-side fix (optional, sentinel `requestOfflineBatch`): requests EVERY `offline_batch` of the offline catch-up, not only the first. The server delivers the backlog one batch of 100 per request and holds the rest, live messages included, until asked again, so Baileys ≤7.1 went deaf after a backlog of more than 100 stanzas. Ported from Baileys 7.2 (next request 100ms after the last stanza with an `offline` attribute; stops on `CB:ib,,offline` or close). |

The receive-side patches are optional: when their anchor is missing (a Baileys version that
already changed that code) the script prints a warning and continues instead of failing the
postinstall. Without the `<status>` ack WhatsApp stops delivering every message to the bot
(connected but deaf), so `src/connection.js` also checks at runtime: `attachReceptionGuards()`
adds a fallback ack when `socket.ws` has no `CB:status` listener, and a reception watchdog
(`src/utils/receptionWatchdog.js`) reconnects when live message stanzas arrive but no
`messages.upsert` follows for 2 minutes (at least 3 pending, at most once per 10 minutes).
Baileys is pinned to an exact version (`7.0.2`); 7.1+ changed the anchored send code and
needs the patches ported before bumping.

Runtime reception rules (keep them when refactoring):

- Offline catch-up: `attachReceptionGuards()` also wires `src/utils/offlineCatchUp.js`. It
  shows the backlog delivery progress in Termux (big backlog or slower than 5s) and, if no
  offline stanza arrives for 5s during the catch-up, sends one more `offline_batch` through
  `socket.sendNode` (safety net if the patch is missing; gives up after 12 silent tries).
- Message timing (`src/utils/messageTiming.js`): the start cutoff is set once, when
  `connect()` first runs (`markBotStarting`), and never moves on reconnects. The server
  clock comes from the `t` attribute of `CB:success` (`learnServerClock`); once known,
  every message is checked against the cutoff, whatever the upsert type. Messages sent
  before the start never become commands. Messages sent after it are executed even when
  delivered late (the catch-up holds them), up to 30 minutes; otherwise the 5-minute stale
  rule applies. Stale commands older than 1 hour from other people only go into a periodic
  summary line instead of one log line each.
- Session repair (`src/utils/sessionRepair.js`): only `pkmsg`/`msg` failures (for example
  Bad MAC) count toward deleting a contact's 1:1 session files. Duplicates ("Key used
  already or never filled", "old counter") and group sender-key failures (`skmsg`, "No
  session found to decrypt message") are ignored: Baileys already handles them, and
  deleting a healthy session only made things worse.

The single source of truth is `scripts/patch-baileys.mjs`. It contains the Baileys
compatibility edits directly, following the same self-contained pattern used by
Spider Bot X. The script applies transformations anchored to code snippets instead of
line numbers and uses sentinels to keep repeated runs idempotent.

The script runs on `postinstall`, so every `npm install` / `npm ci` reapplies the
edits. It is pure JavaScript and does not depend on the `patch` binary, which is absent
on Termux and slim Docker images. A missing anchor or required snippet throws an error
and stops the postinstall instead of leaving a partially compatible Baileys unnoticed.

Rules:

- never edit `node_modules/baileys` directly without also updating
  `scripts/patch-baileys.mjs`
- when bumping Baileys, run `npm install` and read the postinstall output; a failure
  means upstream changed one of the anchored snippets
- to fix an upstream change, update the anchor or replacement in the single script and
  rerun `npm run patch:baileys`

### Sound stickers (runtime proto extension)

`src/services/audioSticker.js` sends WhatsApp's native sound stickers
(`Message.audioStickerMessage` = field 134, a `FutureProofMessage` wrapping a
`stickerMessage` whose `audioMessage` is field 26). Baileys 7.0.x does not know these
fields, so `installAudioStickerProto()` wraps `proto.Message.encode` and
`proto.Message.StickerMessage.encode` at runtime instead of patching node_modules.
The message is sent with `socket.relayMessage` because `generateWAMessageFromContent`
drops unknown fields. Remove the wrapper once Baileys ships these fields.

## HOSTING_AND_PTERODACTYL

The project README currently highlights the supported hosts in its installation section.
Treat `README.md` as the source of truth for host names and links.

Installation tutorials stay in `README.md`.

If the topic is about hosting, VPS setup, startup configuration, schedules, SFTP, Pterodactyl panel usage, or backup flow, agents should also load:

- `.agents/skills/pterodactyl-specialist/SKILL.md`

That skill is the specialized source for Pterodactyl guidance.

## STABILITY_AND_ERRORS

Stability mechanisms:

- `DEVELOPER_MODE` in `src/config.js` increases logging
- runtime logs are stored in `assets/temp/wa-logs.txt`
- `src/utils/badMacHandler.js` helps recover from repeated session failures
- TIMEOUT_IN_MILLISECONDS_BY_EVENT throttles event execution

Use these custom error classes:

- `InvalidParameterError`
- `WarningError`
- `DangerError`

These are expected by the bot flow and produce cleaner automatic replies.

## AGENT_RULES

Agents working in this repository should follow these rules:

- prefer `AGENTS.md` as the primary project context source
- use `README.md` for installation and end-user tutorials
- treat the repository as modular and file-oriented
- avoid manual JSON reads from `database/` in command code
- prefer existing helpers and services before adding new primitives
- never modify `assets/auth/` manually
- when supporting users, stay read-only unless explicitly asked to change code
- when support needs extra context, load only the relevant sections or files
- never expose the values of `OPENAI_API_KEY`, `LINKER_API_KEY`, or `SPIDER_API_TOKEN`

## SKILLS

This repository uses a local skills pattern to help AI agents load specialized context only when needed.

Current local skill directory:

- `.agents/skills/*`

Current local skill:

- `pterodactyl-specialist` → focused instructions for Pterodactyl panel usage, hosting workflows, files, databases, backups, schedules, bots, and APIs

Skill usage rule:

- if the topic is about hosting or **Pterodactyl**, load `.agents/skills/pterodactyl-specialist/SKILL.md`

This keeps support and agent workflows selective instead of forcing every answer to carry all hosting knowledge by default.

## DOESN'T RUNS

Do not run `npm test` or `npm start` in this repository.
