# Windows voice test: checklist

Thanks for testing. This takes about 15 minutes once the app is installed.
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

Please read this before you agree to the test.

- **While it runs**, it watches the keyboard and mouse for its two shortcuts:
  double-tap **Ctrl** (dictate), and **Ctrl+Alt+Space** (talk to Flow).
  Windows passes it every key press, click and mouse movement; it only
  uses them to tell a plain Ctrl tap from Ctrl used with another key, a
  click or the mouse wheel. It doesn't record or send what you type or where you click.
- While Collabute runs, **Ctrl+Alt+Space belongs to it**: other apps don't
  get that key combination.
- **Over a window run as administrator, double-tap Ctrl does nothing.**
  Windows doesn't pass keys from administrator windows to normal apps.
- **Where your voice goes.** Whenever Collabute is listening (below), what
  the microphone hears is sent over the internet to the speech service
  Collabute uses, which turns it into text. Collabute's **test (DEV)
  server** sets up each of these connections. The words then go to that DEV
  server: dictated text to be tidied up before it's typed in, and requests
  to Flow so Flow can answer them.
- **Dictation (double-tap Ctrl):** the microphone is on from your double-tap
  until you tap Ctrl once to finish. Then it closes.
- **Flow (Ctrl+Alt+Space, or Talk to Flow on the home screen) is a
  conversation, not a single question.** The microphone turns on when you
  start, and what you say is sent to Flow. After that, Collabute keeps
  listening **on its own, without you pressing anything**:
  - **While Flow answers out loud**, it listens so you can talk over Flow.
    If you speak, Flow stops and what you said is sent to Flow as your next
    request.
  - **After Flow answers**, it listens again for **up to 30 seconds**.
    Anything said in that time is sent to Flow as your next request. Flow
    answers, and the 30 seconds start again.
  - It stops listening when nobody speaks for 30 seconds after Flow's
    answer (about 10 seconds if you start Flow and say nothing).
  - So **during a Flow conversation, anything said near your PC, by you or
    by anyone else in the room, can be sent to Flow.**
- **The microphone can stay open up to 40 seconds longer.** Collabute keeps
  it open for up to 40 seconds after Flow last started listening or
  talking, so Flow's voice doesn't cut out when you speak again. Windows may
  show the microphone as in use then. Once the listening above has ended,
  what the microphone hears in this extra time isn't sent anywhere.
- **To end a Flow conversation right away**, without sending anything else:
  - click **Stop** on the card at the top of the screen (it's usually there
    while Flow is thinking or talking), or
  - open Collabute Dev and click the Flow button on the home screen. During
    a conversation it says **Listening…**, **Working on it…** or
    **Speaking…**, and one click ends it at any point, or
  - while Flow is talking, press **Ctrl+Alt+Space**.

  While the card says **Flow is listening**, pressing **Ctrl+Alt+Space**
  sends anything you've already said to Flow first, and the conversation
  can go on. If you haven't said anything, it just stops listening.
  **Quitting** Collabute (below) stops everything.
- To put your words into another app, it puts the text on the clipboard,
  presses **Ctrl+V** for you, and then puts back what was on your clipboard
  before: text, formatted text and pictures come back. **Copied files** (from
  File Explorer) don't: if you had copied files, copy them again after
  dictating. If it can't press Ctrl+V for you (for example, an administrator
  window is in front), your words stay on the clipboard instead, and a
  notice tells you to press Ctrl+V.
- **Closing the Collabute Dev window doesn't quit it.** It keeps running in
  the tray by the clock (click the **^** arrow if you don't see its icon),
  and the shortcuts keep working. To quit it, right-click the Collabute icon
  by the clock, then **Quit**. Then all of this stops.

## If a shortcut does nothing

If double-tapping **Ctrl** or pressing **Ctrl+Alt+Space** does nothing at
any step (other than over an administrator window, see step 14):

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
2. Press **Ctrl+Alt+Space** (hold Ctrl and Alt, press Space). Ask out loud:
   "What can you do?" Press **Ctrl+Alt+Space** again to finish.

Expected: a card at the top of the screen shows Flow listening (with a hint
that **Ctrl+Alt+Space** ends it), then thinking, then its answer
(it may also answer out loud). Notepad keeps the focus: if you type
afterwards, the letters go into Notepad. (If Flow says it can't answer right
now, write that down, it's still useful.) If the keys do nothing, see **If a
shortcut does nothing** above.

What happened: ______________________________________________

## 6. Hold the Flow keys down

1. Click into Notepad.
2. Hold **Ctrl+Alt+Space** down for about 2 seconds, then let go.
3. Say something, then press **Ctrl+Alt+Space** once to finish.

Expected: holding the keys counts as one press. Flow starts listening and
**stays** listening while you hold them; it doesn't start and then stop by
itself. Your one press at the end finishes it.

What happened: ______________________________________________

## 7. The card's buttons

1. Do step 5 again and, while Flow is thinking or talking, click **Stop** on
   the card.
2. Then click somewhere in Notepad and type a few letters.

Expected: Flow stops. Clicking Stop doesn't move the focus away from
Notepad, and your letters go into Notepad. Clicking anywhere around the card
(not on a button) clicks the window underneath, as if the card weren't there.

What happened: ______________________________________________

## 8. Background jobs from the tray

1. Right-click the Collabute icon by the clock.

Expected: you see **Open Collabute** and **Quit**. If Flow is running a job
for you, you also see **Background jobs (n)**; clicking it opens a list at the
top of the screen. Clicking somewhere else closes it.

What happened: ______________________________________________

## 9. Ctrl+click doesn't start dictation

1. Open Edge or Chrome on any page with links.
2. Hold **Ctrl** and click a link, let go of Ctrl, and quickly do it again
   (two quick Ctrl+clicks, like opening two links in new tabs).
3. Then in Notepad, hold **Ctrl** and turn the mouse wheel a little, twice
   quickly (this zooms).

Expected: the links open in new tabs and Notepad zooms, but **dictation
does not start** (no bar at the top of the screen). A real double-tap of
Ctrl (with no click in between) still starts it.

What happened: ______________________________________________

## 10. Close the window

1. Close the Collabute Dev window with the **X** at its top right.
2. In Notepad, dictate a sentence (**double-tap Ctrl**, talk, **tap Ctrl**).
3. Click the Collabute icon by the clock.

Expected: closing the window doesn't quit Collabute. The icon stays by the
clock, dictation still works, and clicking the icon opens the window again.

What happened: ______________________________________________

---

## 11. Lock the screen while dictating

1. Click into Notepad, **double-tap Ctrl** and start talking.
2. Press **Win+L** to lock. Unlock again.
3. Tap Ctrl once. Then try a fresh dictation (**double-tap Ctrl**, talk,
   **tap Ctrl**).

Expected: nothing breaks. Either the first dictation finishes or it is
cancelled; the fresh one works. Ctrl doesn't seem "stuck" (typing Ctrl+C
and Ctrl+V still works normally).

What happened: ______________________________________________

## 12. Ctrl+Alt+Del while dictating

1. Start a dictation in Notepad.
2. Press **Ctrl+Alt+Del**, then click **Cancel**.
3. Try a fresh dictation.

Expected: same as step 11. A fresh dictation works.

What happened: ______________________________________________

## 13. An admin prompt while dictating

1. Start a dictation in Notepad.
2. Start something that asks "Do you want to allow this app to make changes"
   (for example, Start, type "cmd", right-click **Command Prompt**, **Run as
   administrator**). Click **No**.
3. Try a fresh dictation.

Expected: same as step 11. A fresh dictation works.

What happened: ______________________________________________

## 14. An app run as administrator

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

## 15. Microphone blocked in Windows settings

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

## 16. Two screens (only if you have two monitors)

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
