# Getting Zoelae running on a Mac

Two ways. The first needs no Terminal at all.

---

## Option A — double-click

1. Unzip `zoelae-v3.0.2.zip` (double-click it). You get a folder called **zoelae**.
2. Open that folder and double-click **`start-mac.command`**.
3. macOS may say *"cannot be opened because it is from an unidentified developer."*
   Right-click the file instead → **Open** → **Open**. You only have to do this once.
4. A Terminal window opens, sets everything up, and your browser opens at
   <http://localhost:3000>.

Leave that Terminal window open while you use the app. Press **Control-C** in it when you're done.

If it tells you Node.js is missing, do the install step below and double-click again.

---

## Option B — Terminal, step by step

### 1. Check you have Node

Open **Terminal** (Command-Space, type "Terminal", press return) and paste:

```bash
node -v
```

- A version number like `v22.14.0` → good, go to step 2.
- `command not found: node` → install it: download the **LTS** installer from
  <https://nodejs.org>, run it, then **quit and reopen Terminal** and check again.
- A number below `v18` → update from the same place.

### 2. Go to the folder

The reliable way, with no typing of paths:

```bash
cd
```
(press return — this puts you in your home folder), then type `cd ` **with a trailing space**,
drag the **zoelae** folder from Finder onto the Terminal window, and press return.

Terminal fills in the path for you. To confirm you're in the right place:

```bash
ls
```

You should see `package.json`, `server`, `public`, `migrations`. If you don't, you're in the wrong
folder — most likely one level up. Try `cd zoelae` and `ls` again.

> If `ls` shows another `zoelae` folder, macOS nested it when unzipping. `cd zoelae` once more.

### 3. Install (first time only)

```bash
npm install
```

Takes about a minute and prints a lot of lines. Warnings are normal; an `added N packages` line at
the end means it worked.

If it fails with something about `gyp`, `node-gyp` or a missing compiler:

```bash
xcode-select --install
```

Accept the dialog, wait for it to finish, then run `npm install` again.

### 4. Start it

```bash
npm start
```

You should see:

```
Emails go to the local outbox: http://localhost:3000/dev/outbox
Zoelae running at http://localhost:3000
```

The Terminal now looks frozen. That is correct: the server is running and holding the window.
Don't close it. The database is created the first time; there is nothing else to set up.

### 5. Open it in your browser

Go to <http://localhost:3000>. The site starts **empty**: there is no demo account any more.
Click **Create account** and make your own, exactly as a visitor would.

### 6. Stopping and restarting

- Stop: click the Terminal window and press **Control-C**.
- Start again later: `cd` back to the folder and run `npm start`. Step 3 is one-time only.

> **Coming from an earlier build?** Copy your old `data` folder into the new folder and your
> accounts and works come with you (an older `data/artcave.db` is picked up automatically). To start
> completely fresh instead, run `npm run backup` (just in case) and then `npm run reset -- --yes`.

---

## What to try once it's running

**The front door** — <http://localhost:3000>. The backdrop paints itself and keeps layering. The
works shown are invented examples and are labelled that way.

**Create an account** — your name, email and a password of 8 or more characters. A new account
opens on an empty collection with one step waiting: add your first work.

**Add a real photo** — from your phone, if you like. Location data is stripped on upload, and a
thumbnail and display copy are made, so the grid stays quick even with large photos.

**Share it** — choose **Select** on the collection, pick works, then **Create shared link**. Open the
link in a **private window** (Command-Shift-N in Chrome, Command-Shift-P in Safari) to see what a
viewer sees: the passcode door first, then only what you allowed.

**Forget your password on purpose** — sign out, click **Forgot it?** on the sign-in card, enter
your email. On your computer nothing is really sent; the page points you to
<http://localhost:3000/dev/outbox>, where the email is waiting. Its link lets you choose a new
password, and any other browser you were signed in on is signed out.

**Import a spreadsheet** — on the Collection page, *Import from a spreadsheet*. Use your own Excel
list or the template it offers. Add the photos (or a zip of them) on the second screen.

**For sale and sold** — edit a work and choose its status. The tabs above the collection filter by it.

**Clients** — in *Account settings*, choose *I sell it (gallery)*. A Clients page appears: add or
import clients, then *Send works* to email them a shared link or a PDF. On your computer the emails
land in <http://localhost:3000/dev/outbox>, PDF attached.

**Account settings, export and delete** — all in the round avatar menu, top right.

**Reports** — the insurance schedule and estate inventory are free during the beta.

**Backups** — in a second Terminal window, in the same folder: `npm run backup`. A dated copy of the
database and every upload appears in `data/backups/`.

---

## If something goes wrong

| What you see | What it means |
| --- | --- |
| `command not found: node` | Node isn't installed, or Terminal needs reopening after installing it |
| `command not found: npm` | Same — npm ships with Node |
| `Could not read package.json` | You're in the wrong folder. Redo step 2 |
| `no such file or directory` | Same as above |
| `EADDRINUSE :::3000` | Something else is on port 3000. Run `PORT=3001 npm start` and use <http://localhost:3001> |
| `gyp ERR!` during install | Run `xcode-select --install`, then `npm install` again |
| Browser says "can't connect" | The server isn't running — check the Terminal window still shows the "running at" line |
| Page loads but is unstyled | Hard-refresh: Command-Shift-R |

Whatever the error, copy the **last ten lines** of Terminal output and send them over — that's
usually enough to tell exactly what happened.
