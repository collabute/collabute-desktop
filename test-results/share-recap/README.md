# Share drawer

The meeting header's hover-to-reveal share pill is replaced by one **Share** button (plus a quick copy-link icon) that opens a side drawer:

- **Link** (first, default): private or public link. Public shows the 7-day, no-sign-in warning inline. The footer copies it.
- **Slack**: attendees matched to Slack are picked by default; one DM each, with the exact message previewed (Edit switches to the raw text).
- **Email**: attendees picked by default, extra addresses can be added. Sent by the gateway in the Collabute email template (`POST /api/meetings/:id/recap-email`), reply-to is the sender. "Use Gmail" still opens a plain draft.
- **Team**: everyone in the organization, or picked teammates. Teammates who already have access aren't offered again.
- **Already shared**: in-app access (with Remove) and past Slack/email sends from the meeting trail.

Serve with `bun x vite --config vite.renderer.config.ts --port 5183`, then open `/test-results/share-recap/index.html`. `?channel=slack|email|team` opens that tab, `?open=0` leaves the drawer closed, `&theme=light` for Paper. Vite doesn't watch `test-results/`, so restart it after editing the fixture.

[Link](link.png) · [Public link](public-link.png) · [Slack](slack.png) · [Email](email.png) · [Team](team.png)
