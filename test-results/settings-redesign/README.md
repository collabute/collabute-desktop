# Settings redesign

Every settings page now follows collabute.ai's design language, matching `docs/design-mockups/04-settings-dark.png`.

- **Headline:** each page opens with a serif headline and an italic turn ("Profile. *Make it yours.*", "Team. *Who’s in the room.*"). Sub-pages are pill tabs under it. The copy lives in `settings-nav.ts`, next to each nav item.
- **Building blocks:** `settings-ui.tsx` holds `SettingsSection` (eyebrow label, optional description and action), `SettingsCard`/`SettingsRow` (framed card, hairline rows, control on the right) and `SettingsChoice` (pill segmented control). Every page uses these, so spacing, type and controls match.
- **Profile:** account row with sign out; Night / Paper / Match macOS shown as preview cards; recording toggles; permissions with a mint "Allowed". The trust score moved to AI behavior, its only home now.
- **Notifications, AI behavior, Sidekick:** pill choices instead of boxed segmented controls; focus areas as check tiles; Sidekick's sections share the same rows.
- **Dictation:** "Start and finish" with key caps (a modifier shows twice for double-tap); recent dictations as copyable rows.
- **Connectors / MCP:** softer provider cards in tone colours; MCP as numbered steps with agent tiles and mono snippets.
- **Team / Organization:** member rows with role pills, dashed marks for pending invites, and policy toggles. Where a member can't edit, the section description says "Only admins can change this."
- **Billing / Refer:** serif plan name and balance, seat and referral stats as numbers.
- **Help / About:** same sections; update states as rows.

The mockup's "Landscape on Home" and "Reduce motion" toggles were left out because there's no setting behind them yet.

Preview: `/test-results/settings-redesign/index.html?tab=<id>`, with `&theme=light`.

[Profile](profile.png) · [Notifications](notifications.png) · [Dictation](dictation.png) · [AI behavior](ai-behavior.png) · [Sidekick](sidekick.png) · [Connectors](connectors.png) · [MCP](mcp.png) · [Team](team.png) · [Organization](organization.png) · [Billing](billing.png) · [Refer](refer.png) · [Help](help.png) · [About](about.png) · [Profile, Paper](profile-paper.png) · [Team, Paper](team-paper.png) · [Profile, narrow](profile-narrow.png)
