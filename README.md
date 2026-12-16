# InfoBoard Sidebar (SillyTavern Extension)

A lightweight, immersive **roleplay HUD** for SillyTavern.

InfoBoard Sidebar reads a structured `<info_board>` from the bot's replies and shows it as a clean, story-focused sidebar instead of cluttering the chat.
Made for **story-driven RP**, not stats or DnD.

---

## ✨ Features

- A "Current State" sidebar for your RP, split into sections (Presence, Mind, Connection, World... or whatever you make)
- Fields can be text, chips, bars (`45%` or `18/20`), or a monospace "thought" line
- **Per-bot boards**: give each character (or group) their own fields, prompt, mode and model
- **Save the board into the character card**, so it comes along when you share the bot
- Two ways to make boards:
  - **Automatic**: the bot writes the board in every reply
  - **On demand**: press 📥 and a separate request makes the board. It can use a different, cheaper model, without switching your connection
- Boards are saved on each message and swipe, so swiping or editing updates the sidebar
- Boards are hidden from the chat (optional)
- Macros and slash commands for other extensions and STscript
- Works on phones

Everything runs **locally in your browser**. Nothing is sent anywhere except to your own API.

---

## 📸 Screenshots

### Sidebar HUD
![InfoBoard Sidebar](https://i.ibb.co/yBP0YNs6/sidebarhud.jpg)

### Settings
![Settings, General tab](screens/settings-general.png)
![Settings, Fields tab](screens/settings-fields.png)

### Mobile View
![Mobile View](https://i.ibb.co/hJXxq0Kb/mobile2.gif)

---

## 📦 Installation

1. Copy this repo's link.
2. In SillyTavern, open **Extensions → Install extension**.
3. Paste the link and install. Easy!

Needs **SillyTavern 1.13.0 or newer**.

---

## ⚙️ Usage

- The sidebar shows up on the right as **Current State**
- `≡` shows or hides it
- `⚙` opens the settings
- `↻` re-reads the board from the chat
- `📥` makes a new board (On demand mode)
- Click a section title to fold it

---

## 🔄 Automatic vs On demand

### ✨ Automatic (default)
- Adds a short instruction to each generation so the bot writes the board in its reply
- Only the newest board is sent back to the model (saves tokens, and the bot copies stale values less often)
- Best for: one API, zero clicking

### 📥 On demand
- Press 📥 to make a board for the latest message
- Runs as a separate background request. Nothing is added to your chat
- **Model for the board**: "Same as my chat", or any of your connection profiles. Your active connection is never switched
- Can include earlier boards so values stay consistent (`Arousal: 10% → 15% → 20%`)
- Best for: using a cheap or fast model for tracking while a fancy one does the RP

Connection profiles need SillyTavern's built-in **Connection Manager** extension to be enabled. Chat Completion and Text Completion profiles both work.

---

## 🧑‍🤝‍🧑 Per-bot boards

By default every bot shares the **Global board**. In the settings, click **Customize for <name>** to give the current bot its own:

- Fields and sections
- Prompt
- Mode (Automatic / On demand)
- Model for the board (defaults to your current connection)

Just want one bot to stop making boards on its own? While it's on the global board, switch on **Except <name>: only when I press 📥** under the mode cards. It keeps the global fields, but only gets a board when you press 📥.

Changed your mind? **Use global** switches the bot back to the global board, but keeps its custom one parked. **Use <name>'s board** brings it back, and **Delete it** removes it for good.

### 💾 Boards in character cards

- **Save to card** stores the bot's board inside the character card. Anyone you share the card with gets it too. Your connection profile is never included.
- When you open a bot whose card has a board, InfoBoard picks it up automatically.
- **Load from card** puts the card's version back if you've been tinkering.

---

## ⚙️ Settings

The settings window has three tabs. The most-used options are up front and the rest sit under **Advanced**.

### ⚙ General
- Board scope (global or this bot)
- Automatic / On demand, and the model for the board
- Hide the board in chat
- Highlight what changed (off by default)
- Use my SillyTavern theme colors
- Panel opacity, and blur behind the panel
- **Advanced**: where and how the instruction is injected, how many earlier boards and chat messages to include, max reply length, removing `[brackets]`, debug logging

### ▦ Fields
- Sections and the fields inside them
- Display type per field: Text, Text + Bar, Bar only, Chips, Monospace
- Bars can be a percent (`45%`) or current/max (`18/20`), great for HP, mana or counters
- "Fields found in the last board": click one to add it

### ✎ Prompt
- **Auto**: built from your fields
- **Custom**: write your own
- Preview of exactly what gets sent

---

## 🧩 Macros & slash commands

| Command | What it does |
|---|---|
| `{{infoboard}}` | The whole current board as `Key: Value` lines |
| `{{infoboard::Mood}}` | One value |
| `/infoboard-get` / `/infoboard-get Mood` | Same, for STscript |
| `/infoboard-generate` | Make a new board (uses your On demand settings) |
| `/infoboard-toggle` | Show or hide the sidebar |

---

## 🔧 Troubleshooting

### Profiles don't show up
- Click "↻ refresh list" next to the model picker
- Check that you have connection profiles set up, and that Connection Manager isn't disabled

### "The model sent back an empty reply"
- Usually a reasoning model that spent all its tokens thinking. Set **Max reply length** (under Advanced) to Auto or higher.

### The panel looks smeared on my phone
- Turn off **Blur the chat behind the panel**, or raise the opacity.

### Upgrading from an older version
- Your settings, fields and custom prompt are moved over automatically the first time it loads
- Settings now live in SillyTavern's settings file instead of your browser, so they're the same on every device

---

## 🛠 For developers

The extension is plain ES modules, so there is no build step. SillyTavern loads `index.js` directly.

```
index.js          entry point
src/              settings, parsing, prompts, generation, chat hooks, commands
src/ui/           sidebar panel and settings window (one file per tab)
style.css
tests/            automated tests (jsdom + a fake SillyTavern)
```

```
npm install
npm test
npm run lint
```

`node_modules` and the dev tools are only for working on the extension. Users don't need them.

---

## ⚠️ Notes

- This is a **third-party extension**
- SillyTavern doesn't auto-update it. Use "Update" in the extensions menu
- Open to suggestions and feedback!

---

## 📝 Changelog

### v2.2.2
- Bars understand **current/max** values like `18/20` or `3 out of 4` (HP, mana, counters...), not just percentages
- New "Bar value" option in the field editor: Percent (45%) or Current / max (18/20). It changes what the bot is asked to write
- Optional fixed **Max** for current/max bars (e.g. 20 HP): the bot is told the max, and a plain `15` shows as 15/20. Leave it empty if the max can change
- "Bar only" fields with current/max show the numbers next to the label
- Fixed: a board made with 📥 could be replaced by an older board the bot wrote into the message text (e.g. after a reload or on another device)

### v2.2.1
- New: **Except <bot>: only when I press 📥**. A bot can keep the global board but only get one when you press 📥, while every other bot stays automatic (Settings → General)
- Settings now show who each section applies to ("<bot> only", "All bots on the global board", "All bots")
- Fixed: on phones the panel could cover SillyTavern's message box and Send button. It now stops right above it, and follows it when the box grows
- Fixed: small layout slips in the phone settings sheet (tab spacing, the board bar not stacking)
- Panel opacity can no longer go below 20% (a 0% panel is invisible)

### v2.2.0
- **Per-bot boards**: each character or group can have its own fields, prompt, mode and model
- "Use global" parks a bot's custom board instead of deleting it
- **Save / load the board in the character card**, with auto-import when you open a bot that has one
- Settings redesigned: General / Fields / Prompt tabs, mode cards, rarely-used options tucked under Advanced, and a full-screen layout on phones
- Field editor uses SillyTavern's own popup
- Collapsible sections, an empty-state hint, and a spinner while a board is generating
- Optional: use your SillyTavern theme colors, highlight changed values, blur behind the panel
- Macros `{{infoboard}}` / `{{infoboard::Key}}` and slash commands `/infoboard-get`, `/infoboard-generate`, `/infoboard-toggle`
- Default panel opacity raised to 90%
- Fixed: settings window and notifications disappearing on phones
- Code split into small modules, with automated tests and lint

### v2.1.1
- On demand mode no longer caps replies at 600 tokens by default (fixes empty replies from reasoning models)
- On demand mode strips all old boards from the main model's context
- Subtitle shows which message the board is from

### v2.1.0
- Requires SillyTavern 1.13.0 or newer
- Automatic mode uses SillyTavern's own prompt injection instead of intercepting network requests (no more fights with other extensions, image gen, or prefills)
- On demand mode sends to the chosen profile directly, without switching your connection profile
- Settings are stored in SillyTavern's settings (synced between devices) and migrated automatically
- Only the latest board is sent to the model by default
- Boards are stored per message and per swipe; swiping or editing updates the sidebar
- All boards in chat are hidden, not just the newest one
- Fixed: "None" history option sent every board
- Fixed: a board could be copied onto a newer message that didn't have one
- Fixed: multi-line values were dropped
- Native browser popups replaced with SillyTavern popups (works on mobile)
- Much lighter: refreshes on SillyTavern events instead of watching every DOM change

### v2.0.0
- Added Manual (on demand) mode
- Added connection profile selection
- Added history context
- Boards stored on messages
- Fixed image generation interference

### v1.0.0
- Initial release

---

## 💙 Credits

Created by **Carmenta** with help from Claude AI.
