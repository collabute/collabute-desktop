# Windows voice test: checklist

Thanks for testing. This takes about 15 minutes once the app is installed.
You need a Windows 10 or 11 PC with a microphone, and a Collabute test
account on the **Pro** plan (ask the person who sent you this). Flow
doesn't work on the Free plan: it refuses to start, and the log says
`403 PLAN_REQUIRED_PRO`. If that happens, the account isn't on Pro: write
it down and ask for a Pro account.

For each step, do what it says, compare with **Expected**, and write what
really happened on the **What happened** line. "Same as expected" is a fine
answer. If something goes wrong, write what you saw and carry on with the
next step.

---

## What this build is

- It is a **test build** named **Collabute Dev**. It talks to Collabute's
  test (DEV) servers, not the real ones.
- It installs **next to** the normal Collabute under its own names, so it
  doesn't replace or remove it:
  - its shortcuts on the Desktop and in the Start menu are called
    **Collabute Dev**;
  - it installs into its own folder, `%LOCALAPPDATA%\Programs\Collabute Dev`;
  - in **Settings › Apps › Installed apps** it is **Collabute Dev** followed
    by a version number ending in `-wintest.<number>`;
  - its icon by the clock looks the same as the normal Collabute's, but
    hovering over it says **Collabute Dev**.
- It never updates itself. When the test is over, uninstall it (see the end).
- It sends **no analytics and no session recordings**. The usage analytics
  and screen-recording service in Collabute's normal app (PostHog) is left
  out of this build, and so are the app-usage events (which screens and
  buttons you use) the normal app sends to Collabute's servers. Before the installer is handed out, an automatic check fails
  the build if any PostHog key is left in it.
- It is **not signed**, so Windows warns you before installing it. That is
  expected for a test build.

## What the app does on your PC

Please read this before you agree to the test.

### Always, while it runs

- It watches the keyboard and mouse for its two shortcuts: double-tap
  **Ctrl** (dictate), and **Ctrl+Alt+Space** (talk to Flow). Windows passes
  it every key press, click and mouse movement; it only uses them to tell a
  plain Ctrl tap from Ctrl used with another key, a click or the mouse
  wheel. It doesn't record or send what you type or where you click.
- **Ctrl+Alt+Space belongs to it**: other apps don't get that key
  combination.
- **Over a window run as administrator, double-tap Ctrl does nothing.**
  Windows doesn't pass keys from administrator windows to normal apps.
- **Closing the Collabute Dev window doesn't quit it.** It keeps running in
  the tray by the clock (click the **^** arrow if you don't see its icon),
  and the shortcuts keep working. To quit it, right-click its icon by the
  clock, then **Quit**. Then all of this stops.

### Dictation (double-tap Ctrl)

- The microphone is on from your double-tap until you tap Ctrl once to
  finish. Then it closes.
- While it's on, what the microphone hears is streamed over the internet,
  through **Vercel's AI Gateway** (a service Collabute uses to reach AI
  models), to a speech-to-text model that turns it into words (the DEV
  server's code picks Microsoft's MAI-Transcribe). Collabute's **DEV
  server** sets up each of these connections.
- The words also go to an AI model to be tidied up (see **What is sent,
  and where** below). This happens **while you are still talking**, a
  sentence or so at a time, not only when you finish.
- **Everything you dictate is saved on this PC**, encrypted, in Collabute
  Dev's own data (up to your last 500 dictations), so you can find it again.
  It stays until you delete it. To delete it: open Collabute Dev, click
  **Dictation** in the menu on the left, then **Clear history**. Deleting the
  app's data folder (step 3 of **Uninstall**, at the end) deletes it too.
- To put your words into another app, it puts the text on the clipboard,
  presses **Ctrl+V** for you, and then puts back what was on your clipboard
  before. Text, formatted text and pictures come back, but only as text,
  HTML, RTF or a picture: something copied in an app's own format (for
  example cells copied in Excel) comes back as plain or formatted text, not
  as cells. **Copied files** (from File Explorer) don't come back at all:
  copy them again after dictating.
- If it can't press Ctrl+V for you (for example, an administrator window is
  in front), your words stay on the clipboard instead, and a notice tells
  you to press Ctrl+V. **What was on your clipboard before is then not put
  back.**

### Flow (Ctrl+Alt+Space, or Talk to Flow on the home screen)

Flow is a **live spoken conversation**, like a phone call, not a single
question.

- **Where your voice goes.** From the moment you start Flow, the microphone
  is on and **everything it hears is streamed live**, without a break, over
  the internet through **Vercel's AI Gateway** to a **voice AI model** that
  listens and talks back. The DEV server's code allows only one model for
  this: **Grok Voice 3.0** (`spacexai/grok-voice-3.0`). Collabute requires
  that this model only be used with **zero data retention** on Vercel's AI
  Gateway, meaning the provider isn't supposed to keep your audio. That is
  Collabute's rule for its setup; this checklist can't promise what Vercel
  or the model's provider do.
  - While Flow talks through your speakers, Collabute sends silence instead
    of your microphone (so the model doesn't hear itself), until you talk
    over Flow: then it sends what you say, starting about half a second
    before. With headphones, your microphone is sent the whole time.
- **What else is sent, and to whom.**
  - The voice model also gets the app's language, your local date and time,
    and Flow's answers to your requests, so it can say them out loud. Those
    answers can include things Flow looked up for you (for example from
    your calendar or email, if your test account is connected to them).
  - When you ask for something Flow has to do or look up, the voice model
    hands your request, in words, back to Collabute on your PC, which sends
    it to the **DEV server** together with the **name of the app that was
    in front** when you started Flow (for example "Notepad" or "Google
    Chrome"; not the window's title or what's in it). Flow, on the DEV
    server, works on it and answers.
  - The DEV server also counts how long each conversation was open.
- **How long it listens.** A Flow conversation doesn't end when you stop
  talking. It ends after a quiet spell:
  - if nothing is said in the first **12 seconds**, it ends;
  - after that, it ends once there have been **30 seconds** without talking
    while Flow isn't talking or working on something;
  - it also ends when you say goodbye or that you're done.

  "Talking" here means **any sound loud enough at the microphone**: your
  voice, but also a TV, music, or people talking nearby. **There is no time
  limit**: as long as there is sound near your PC, the conversation stays
  open and the microphone keeps streaming, and what other people say can be
  taken as a request to Flow.
- **To end a Flow conversation right away:**
  - press **Ctrl+Alt+Space**: during a conversation it always hangs up,
    whether Flow is listening, working or talking; or
  - click **Stop** on the card at the top of the screen (it's there while
    Flow is working or talking); or
  - open Collabute Dev and click the Flow button on the home screen. During
    a conversation it says **Listening…**, **Working on it…** or
    **Speaking…**, and one click ends it; or
  - quit Collabute Dev (above).

  Ending the conversation turns the microphone off straight away.
- **Please end the conversation (Ctrl+Alt+Space) before you step away from
  your PC, and before you talk about anything private.**
- **If a live conversation can't start** (Collabute couldn't get a live
  connection from the DEV server), Flow falls back to an older way for the
  next 5 minutes. The log says which one was used; you don't need to tell
  them apart. In the older way:
  - what you say is turned into words by the same speech-to-text service as
    dictation, and the words are sent to Flow on the DEV server, with the
    name of the app in front; Flow's answers are read out by a voice the DEV
    server makes with ElevenLabs;
  - Flow listens one turn at a time: **Ctrl+Alt+Space** finishes what you're
    saying and sends it (instead of hanging up), and while Flow is talking it
    stops Flow;
  - after each answer it listens again, on its own, for **up to 30
    seconds**, and anything said then is sent to Flow as your next request;
  - the microphone can stay on up to **40 seconds** longer than that (Windows
    may show it as in use), but what it hears then isn't sent anywhere.

### What is sent, and where

In short (the sections above have the details):

- **Your voice while dictating** → Vercel's AI Gateway → a speech-to-text
  model (Microsoft's MAI-Transcribe) that turns it into words.
- **The words you dictate** → Collabute's DEV server → Vercel's AI Gateway
  → a second AI model, **Llama 4 Scout** (Meta's), which removes filler words
  and fixes punctuation. It is sent **while you talk**, with the name of the
  app you are dictating into and up to the last 600 characters you said
  earlier in the same dictation. Collabute **asks** Vercel to use only
  providers that keep nothing (zero data retention) and don't train on it;
  that is a request Collabute makes, not a promise this checklist can make.
  To stop this, turn off **Settings › Dictation › Clean up as I talk**: then
  only quick fixes on your PC are made.
- **Your voice while Flow is on** → Vercel's AI Gateway → the voice model
  Grok Voice 3.0 (see **Flow** above).
- **What you ask Flow to do or look up** → the DEV server → Collabute's
  meeting service (also a DEV server) → an AI model, **Claude Haiku 5.5**
  (Anthropic's), reached through **OpenRouter** (another service for
  reaching AI models). With your request go the name of the app in front,
  and whatever Flow looks up for you on the way (for example your calendar
  or email, if your test account is connected to them). If that model is
  busy, OpenRouter may use OpenAI's GPT-6 Luna instead.
- **Flow conversations are kept.** Your requests and Flow's written answers
  are saved on Collabute's DEV servers as chat history, and Flow may save
  short notes from them to remember for later. They stay there after you
  uninstall the app. Ask the person who sent you this checklist if you want
  them removed.
- **No analytics or session recordings** are sent (see **What this build
  is**).

## Before you start: free Ctrl+Alt+Space

Flow's keys are **Ctrl+Alt+Space**, and only one app can have them. Some
apps use the same keys, for example the quick prompt in the **Claude**
desktop app. If one does, Collabute Dev can't get them and Flow's keys do
nothing.

1. Turn off anything else that uses **Ctrl+Alt+Space**: change or turn off
   that shortcut in the other app's settings, or quit the app (right-click
   its icon by the clock, then **Quit**).
2. If Collabute Dev is already running, quit it (right-click its icon by the
   clock, **Quit**) and open it again from the Start menu, so it can take
   the keys.

## If a shortcut does nothing

If double-tapping **Ctrl** or pressing **Ctrl+Alt+Space** does nothing at
any step (other than over an administrator window, see step 15):

1. Open Collabute Dev from the icon by the clock. Look at the home screen,
   and at **Settings › Dictation** and **Settings › Voice**.
2. If one of them says **"The dictation shortcut isn't working"** or **"The
   Talk to Flow shortcut isn't working"**, write down the exact words, then
   do what it says. To keep testing Flow, use the **Talk to Flow** button on
   the home screen instead of the keys.
3. If nothing says so, write down which step it was and what you pressed.
   That's a bug worth reporting.

Either way, carry on with the next step, and send the log at the end.

---

## 1. Install (about 2 minutes)

1. Download the file you were sent. Its name ends in `-wintest.<number>-Setup.exe`.
2. Double-click it.
3. Windows shows a blue box: **"Windows protected your PC"**. Click
   **More info**, check that the app name is the file you downloaded, then
   click **Run anyway**.
   - If your browser blocked the download first, open the downloads list and
     choose **Keep** (in Edge: **…** next to the file, then **Keep**, then
     **Keep anyway**).
4. Follow the installer and click **Install**, then **Finish**.

Expected: **Collabute Dev** opens in a normal Windows window, with the
usual title bar across its top and **minimise**, **maximise** and **close**
buttons at its top right. There is a Collabute icon by the clock (click the
**^** arrow by the clock if you don't see it).

What happened: ______________________________________________

## 2. The window

1. Drag the Collabute Dev window by its title bar (the strip across its
   top) to another place on the screen.
2. Drag its bottom-right corner to make it bigger, then smaller.
3. Click **minimise** (the **–** at its top right). Open it again from the
   taskbar.
4. Click **maximise** (the square). Click it again to restore it.
5. Click inside the window, then press and let go of **Alt** on its own.
6. Press **Ctrl** and **-** together, then **Ctrl** and **0**.

Expected: the window moves and resizes like any other window. Minimise,
maximise and restore work. Pressing **Alt** doesn't make a menu bar (File,
Edit, View…) appear. **Ctrl** and **-** makes everything smaller, and
**Ctrl** and **0** puts it back. The inside of the window has no see-through
or flickering areas.

What happened: ______________________________________________

## 3. Sign in

1. In Collabute Dev, click **Sign in**. Your web browser opens.
2. Sign in with your **test account**.
3. When the browser asks to open **Collabute Dev**, click **Open**.
4. Go through the setup screens. On the voice screen:
   - There is a **Microphone** row and **no Accessibility** row.
   - Click in the **Try it** box, **double-tap Ctrl** (press and let go of
     Ctrl twice, quickly), say "this is a test", then **tap Ctrl once**.

Expected: you are signed in. The words you said appear in the **Try it** box.
No screen mentions Accessibility, the notch, ⌘ or System Settings.

What happened: ______________________________________________

---

## 4. Dictate into Notepad

1. Open **Notepad** (Start, type "Notepad"). Click in it.
2. **Double-tap Ctrl**, say a sentence, then **tap Ctrl once**.

Expected: a small dark bar appears at the top middle of the screen while you
talk. Your sentence appears in Notepad a moment after you tap Ctrl. Notepad
stays the window you're typing in.

What happened: ______________________________________________

## 5. Dictate into a browser

1. Open Edge or Chrome, and click into any text field (a search box, or a new
   email).
2. **Double-tap Ctrl**, say a sentence, **tap Ctrl once**.

Expected: the sentence appears in the field.

What happened: ______________________________________________

## 6. Talk to Flow

1. Click into Notepad.
2. Press **Ctrl+Alt+Space** (hold Ctrl and Alt, press Space). Ask out loud:
   "What can you do?" Wait for Flow to answer out loud.
3. Press **Ctrl+Alt+Space** again to end the conversation.
4. Start Flow again the same way, ask "What time is it?", and after Flow's
   answer **stay quiet** (and keep the room quiet if you can) for about a
   minute. Watch the card, and the microphone icon Windows shows by the
   clock while an app uses the microphone.

Expected: a card at the top of the screen shows Flow listening (with a hint
that **Ctrl+Alt+Space** ends it), then Flow's words while it answers out
loud. In step 3 the conversation ends at once: Flow stops, the card goes
away. In step 4 the conversation ends by itself about 30 seconds after
Flow's answer: the card goes away, and so does the microphone icon (it may
take a little longer if Flow fell back to the older way). Notepad keeps the
focus throughout: if you type afterwards, the letters go into Notepad. (If
Flow says it can't answer right now, write that down, it's still useful.) If
the keys do nothing, check **Before you start** and **If a shortcut does
nothing** above. If Flow won't start at all and the log says
`PLAN_REQUIRED_PRO`, the test account isn't on Pro.

What happened: ______________________________________________

## 7. Hold the Flow keys down

1. Click into Notepad.
2. Hold **Ctrl+Alt+Space** down for about 2 seconds, then let go.
3. Say something, wait for Flow's answer, then press **Ctrl+Alt+Space** once
   to end the conversation.

Expected: holding the keys counts as one press. Flow starts listening and
**stays** in the conversation while you hold them; it doesn't start and
then hang up by itself. Your one press at the end ends it.

What happened: ______________________________________________

## 8. The card's buttons

1. Start Flow and ask "What's on my calendar tomorrow?". While the card
   shows Flow working on it, or Flow is talking, click **Stop** on the card.
2. Then click somewhere in Notepad and type a few letters.

Expected: the conversation ends: Flow stops and the card goes away. Clicking
Stop doesn't move the focus away from Notepad, and your letters go into
Notepad. Clicking anywhere around the card (not on a button) clicks the
window underneath, as if the card weren't there.

What happened: ______________________________________________

## 9. Background jobs from the tray

1. Right-click the Collabute icon by the clock (hovering over it says
   **Collabute Dev**).

Expected: you see **Open Collabute** and **Quit**. If Flow is running a job
for you, you also see **Background jobs (n)**; clicking it opens a list at the
top of the screen. Clicking somewhere else closes it.

What happened: ______________________________________________

## 10. Ctrl+click doesn't start dictation

1. Open Edge or Chrome on any page with links.
2. Hold **Ctrl** and click a link, let go of Ctrl, and quickly do it again
   (two quick Ctrl+clicks, like opening two links in new tabs).
3. Then in Notepad, hold **Ctrl** and turn the mouse wheel a little, twice
   quickly (this zooms).

Expected: the links open in new tabs and Notepad zooms, but **dictation
does not start** (no bar at the top of the screen). A real double-tap of
Ctrl (with no click in between) still starts it.

What happened: ______________________________________________

## 11. Close the window

1. Close the Collabute Dev window with the **X** at its top right.
2. In Notepad, dictate a sentence (**double-tap Ctrl**, talk, **tap Ctrl**).
3. Click the Collabute icon by the clock.

Expected: closing the window doesn't quit Collabute. The icon stays by the
clock, dictation still works, and clicking the icon opens the window again.

What happened: ______________________________________________

---

## 12. Lock the screen while dictating

1. Click into Notepad, **double-tap Ctrl** and start talking.
2. Press **Win+L** to lock. Unlock again.
3. Tap Ctrl once. Then try a fresh dictation (**double-tap Ctrl**, talk,
   **tap Ctrl**).

Expected: nothing breaks. Either the first dictation finishes or it is
cancelled; the fresh one works. Ctrl doesn't seem "stuck" (typing Ctrl+C
and Ctrl+V still works normally).

What happened: ______________________________________________

## 13. Ctrl+Alt+Del while dictating

1. Start a dictation in Notepad.
2. Press **Ctrl+Alt+Del**, then click **Cancel**.
3. Try a fresh dictation.

Expected: same as step 12. A fresh dictation works.

What happened: ______________________________________________

## 14. An admin prompt while dictating

1. Start a dictation in Notepad.
2. Start something that asks "Do you want to allow this app to make changes"
   (for example, Start, type "cmd", right-click **Command Prompt**, **Run as
   administrator**). Click **No**.
3. Try a fresh dictation.

Expected: same as step 12. A fresh dictation works.

What happened: ______________________________________________

## 15. An app run as administrator

Windows doesn't pass keys from an administrator window to normal apps, so
Collabute can't see the Ctrl key while one is in front. This step checks
that this is all that happens, and that no dictation is lost.

1. Start, type "Notepad", right-click it, **Run as administrator**, click
   **Yes**. Also open a normal Notepad, and put the two side by side.
2. Click in the **administrator** Notepad, **double-tap Ctrl**, and wait a
   few seconds.

   Expected: **nothing happens**: no bar at the top of the screen. This is
   the expected result, not a bug.

3. Click in the **normal** Notepad, **double-tap Ctrl**, and say a sentence.
   Then **tap Ctrl once** and, straight away, click inside the
   **administrator** Notepad.

Expected, one of these:

- **A.** Nothing is typed into the administrator Notepad. A notice says
  **Dictation copied** and to press **Ctrl+V**. Press **Ctrl+V** in the
  administrator Notepad: your sentence appears.
- **B.** Your sentence appears in the **normal** Notepad (you clicked a bit
  after Collabute pasted). That's fine. To try for A, do step 3 again and
  click sooner.

Either way, **nothing you said may be lost**: your sentence is in the normal
Notepad, on the clipboard, or under **Dictation** in Collabute Dev. If it is
in none of those, or it was typed into the administrator Notepad without
you pressing Ctrl+V, that's a bug: write it down.

Step 2, and which one you got in step 3 (A or B): ____________________

## 16. Microphone blocked in Windows settings

1. Open **Settings › Privacy & security › Microphone**. Turn off **Let
   desktop apps access your microphone**.
2. In Notepad, **double-tap Ctrl** and talk.
3. In Collabute Dev, open **Settings › Dictation** and the voice setup (or
   **Settings › Voice**).
4. Turn the setting back **on**.

Expected: with the microphone off, Collabute says plainly that **Windows is
blocking the microphone** and where to turn it on. It doesn't freeze or
pretend to listen. With it back on, dictation works again.

What happened: ______________________________________________

## 17. Two screens (only if you have two monitors)

Best if the two screens have different scaling (Settings › System › Display ›
Scale, for example 100% and 150%).

1. Move the mouse to the second screen, click into a text field there, and
   dictate.
2. Do the same on the first screen.

Expected: the card appears at the top of the screen the mouse is on, at a
normal size and sharp (not blurry, not huge or tiny).

What happened: ______________________________________________

---

## Send the log

The log is a text file. To find it:

1. Press **Win+R**, paste this, and press Enter:

   `%APPDATA%\Collabute Dev-dev-api-dev.collabute.ai\logs`

2. A folder opens with **main.log** in it.

Send **main.log** with this checklist (filled in) to the person who asked
you to test. The log has app events and errors, not what you dictated.

## Uninstall

1. Quit the app: right-click its icon by the clock (the one that says
   **Collabute Dev** when you hover over it), **Quit**.
2. Open **Settings › Apps › Installed apps**, find **Collabute Dev** (with a
   version ending in `-wintest.<number>`), click **…**, then **Uninstall**.
3. Optional: to remove its data too, delete the folder from **Send the log**
   (`%APPDATA%\Collabute Dev-dev-api-dev.collabute.ai`).

This removes the **Collabute Dev** shortcuts from the Desktop and the Start
menu and its folder `%LOCALAPPDATA%\Programs\Collabute Dev`. Your normal
Collabute, if you have it, keeps its own shortcuts (called **Collabute**),
folder and entry in Installed apps.

Without the optional step 3, your dictation history stays in that data
folder (encrypted). To delete it, do step 3, or before uninstalling use
**Dictation › Clear history** in the app.

One small thing stays behind: a Windows setting that says which app opens
`collabute-dev://` links (the links your browser uses to hand the sign-in
back to Collabute Dev). It is harmless: with the app gone, such a link does
nothing except, at most, make Windows say it can't open it. Your normal
Collabute uses its own `collabute://` links and isn't affected.

---

Windows version (Settings › System › About): ____________________

Anything else you noticed: ______________________________________
