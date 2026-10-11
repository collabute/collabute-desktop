# Login and onboarding redesign

Signing in and signing up share one browser flow (the gateway's desktop login), so the app has one entry screen. The hosted sign-in page itself is configured in the auth provider's dashboard, not in this repo.

**Login** (`features/onboarding/components/login-screen.tsx`, moved out of `App.tsx`)
- The website hero in the app: Home's landscape for the current time of day, full-bleed, with a serif "Stay on / *the same page*" and one ink-colored pill, "Continue with Collabute". Below it: "New here? The same button sets up your account."
- After you click, the button reads "Waiting for your browser…" and offers "Open it again". Errors appear as a glass note. Terms and Privacy sit in a glass pill at the bottom.

**Setup** (`onboarding-shell.tsx`)
- Every step uses the same layout: the form on the left with a numbered rail (01 Profile, 02 Permissions, 03 Plan) and a serif two-line headline; a scene from collabute.ai on the right (About, Flow, Pricing). The right panel hides on narrow windows.
- **Profile:** underline fields, pill role chips, and a plum pill "Continue". On the right, a "Collabute remembers" paper card writes itself as you type ("Behrooz is a founder at Collabute.") with four completion dots. This replaces the radial progress graph, which is deleted.
- **Permissions:** "Let Collabute listen. / *Only when you say so.*" A framed list with "Allowed" states and pill actions. "System Voice Permission" is now "System audio". The right panel reads "No bot joins your calls."
- **Plan:** "Start your trial. / *14 days of Pro, on us.*" (or "Update payment." / "Move to Business."), a pill Monthly/Annual toggle, and a pill CTA. The right panel uses the Pricing page's dunes and its "Start free. / *Pay as the team grows.*"
- Old splash images removed: `public/onboarding/*-splash.png`, `public/app-splash.jpg`.

Preview: `/test-results/onboarding-redesign/index.html?view=login|login-error|profile|profile-invited|permissions|permissions-recording|plan`, plus `&theme=light` and `&time=HH:MM` (login follows the time of day).

[Login, evening](login.png) · [Morning](login-morning.png) · [Night](login-night.png) · [Waiting](login-waiting.png) · [Error](login-error.png) · [Profile](profile.png) · [Profile filled](profile-filled.png) · [Paper](profile-light.png) · [Invited](profile-invited.png) · [Permissions](permissions.png) · [Recording context](permissions-recording.png) · [Plan](plan.png) · [Plan, paper](plan-light.png) · [Narrow](profile-narrow.png)
