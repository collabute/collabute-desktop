# Windows voice test: checklist

Thanks for testing. This takes about 10 minutes once the app is installed.
You need a Windows 10 or 11 PC with a microphone, and a Collabute test
account (ask the person who sent you this).

For each step, do what it says, compare with **Expected**, and write what
really happened on the **What happened** line. "Same as expected" is a fine
answer. If something goes wrong, write what you saw and carry on with the
next step.

---

## What this build is

- It is a **test build** named **Collabute Dev**. It talks to Collabute's
  test servers, not the real ones, and installs next to the normal Collabute
  without touching it.
- It never updates itself. When the test is over, uninstall it (see the end).
- It is **not signed**, so Windows warns you before installing it. That is
  expected for a test build.

## What the app does on your PC

- **While it runs**, it watches the keyboard for its two shortcuts (double-tap
  **Ctrl**, and **Ctrl+Space**). It only looks at whether those keys are
  pressed. It doesn't record or send what you type.
- **The microphone is only on while you dictate or talk to Flow**, from the
  moment you start until you finish. Nothing listens in between.
- To put your words into another app, it puts the text on the clipboard,
  presses **Ctrl+V** for you, and then puts back what was on your clipboard
  before.
- When you quit it (right-click the Collabute icon by the clock, then
  **Quit**), all of this stops.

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

Expected: **Collabute Dev** opens. There is a Collabute icon by the clock
(click the **^** arrow by the clock if you don't see it).

What happened: ______________________________________________

## 2. Sign in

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

## 3. Dictate into Notepad

1. Open **Notepad** (Start, type "Notepad"). Click in it.
2. **Double-tap Ctrl**, say a sentence, then **tap Ctrl once**.

Expected: a small dark bar appears at the top middle of the screen while you
talk. Your sentence appears in Notepad a moment after you tap Ctrl. Notepad
stays the window you're typing in.

What happened: ______________________________________________

## 4. Dictate into a browser

1. Open Edge or Chrome, and click into any text field (a search box, or a new
   email).
2. **Double-tap Ctrl**, say a sentence, **tap Ctrl once**.

Expected: the sentence appears in the field.

What happened: ______________________________________________

## 5. Talk to Flow

1. Click into Notepad.
2. Press **Ctrl+Space** (hold Ctrl, press Space). Ask out loud: "What can you
   do?" Press **Ctrl+Space** again to finish.

Expected: a card at the top of the screen shows Flow listening, then
thinking, then its answer (it may also answer out loud). Notepad keeps the
focus: if you type afterwards, the letters go into Notepad. (If Flow says
it can't answer right now, write that down, it's still useful.)

What happened: ______________________________________________

## 6. The card's buttons

1. Do step 5 again and, while Flow is thinking or talking, click **Stop** on
   the card.
2. Then click somewhere in Notepad and type a few letters.

Expected: Flow stops. Clicking Stop doesn't move the focus away from
Notepad, and your letters go into Notepad. Clicking anywhere around the card
(not on a button) clicks the window underneath, as if the card weren't there.

What happened: ______________________________________________

## 7. Background jobs from the tray

1. Right-click the Collabute icon by the clock.

Expected: you see **Open Collabute** and **Quit**. If Flow is running a job
for you, you also see **Background jobs (n)**; clicking it opens a list at the
top of the screen. Clicking somewhere else closes it.

What happened: ______________________________________________

---

## 8. Lock the screen while dictating

1. Click into Notepad, **double-tap Ctrl** and start talking.
2. Press **Win+L** to lock. Unlock again.
3. Tap Ctrl once. Then try a fresh dictation (**double-tap Ctrl**, talk,
   **tap Ctrl**).

Expected: nothing breaks. Either the first dictation finishes or it is
cancelled; the fresh one works. Ctrl doesn't seem "stuck" (typing Ctrl+C
and Ctrl+V still works normally).

What happened: ______________________________________________

## 9. Ctrl+Alt+Del while dictating

1. Start a dictation in Notepad.
2. Press **Ctrl+Alt+Del**, then click **Cancel**.
3. Try a fresh dictation.

Expected: same as step 8. A fresh dictation works.

What happened: ______________________________________________

## 10. An admin prompt while dictating

1. Start a dictation in Notepad.
2. Start something that asks "Do you want to allow this app to make changes"
   (for example, Start, type "cmd", right-click **Command Prompt**, **Run as
   administrator**). Click **No**.
3. Try a fresh dictation.

Expected: same as step 8. A fresh dictation works.

What happened: ______________________________________________

## 11. Paste into an app run as administrator

1. Start, type "Notepad", right-click it, **Run as administrator**, click
   **Yes**.
2. Click in that Notepad, **double-tap Ctrl**, say a sentence, **tap Ctrl**.

Expected: Windows doesn't let normal apps type into admin apps, so the text
is **not** typed in. Instead a notice says **Dictation copied** and to press
**Ctrl+V**. Press **Ctrl+V**: your sentence appears. Nothing you said is
lost.

What happened: ______________________________________________

## 12. Microphone blocked in Windows settings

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

## 13. Two screens (only if you have two monitors)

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

1. Quit the app: right-click the Collabute icon by the clock, **Quit**.
2. Open **Settings › Apps › Installed apps**, find **Collabute Dev**, click
   **…**, then **Uninstall**.
3. Optional: to remove its data too, delete the folder from **Send the log**
   (`%APPDATA%\Collabute Dev-dev-api-dev.collabute.ai`).

Your normal Collabute, if you have it, isn't affected.

---

Windows version (Settings › System › About): ____________________

Anything else you noticed: ______________________________________
