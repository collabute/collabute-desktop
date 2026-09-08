# Documents UI review

This pass tightens the Documents page hierarchy and control sizing. Search, filters, sort, and upload use 32px controls. Shared tabs support keyboard navigation. The empty library has one upload action; an unavailable upload service has one Check again action instead of disabled duplicate upload prompts. Search and filtering appear when there are documents to manage. File metadata and previews adapt to available content width. The main app header now identifies Documents instead of falling back to Home.

The browser fixture imports the real DocumentsView and MainContentHeader, with mocked document IPC and simplified sidebar chrome. Preview states:

- `?state=unavailable`: empty library, uploads unavailable
- `?state=empty`: empty library, uploads enabled
- `?state=loading`: list request remains pending
- No parameter: populated library

Verified in the browser: unavailable-to-enabled capability refresh; one upload action in the empty library; upload through the real hook into the mock; file-type filtering; search reset; keyboard navigation between document scopes; consistent 32px controls; split preview at 1440px window width and full detail at 800px; no horizontal overflow at 800px; both themes. The final browser check reported no errors.

31 targeted tests, changed-file lint, and renderer build pass. Existing chat-renderer typecheck errors remain. These checks do not establish that production document storage is configured; the UI reflects the service capability response.

[Unavailable](unavailable.png) · [Empty](empty.png) · [Dark list](list-dark.png) · [Light list](list-light.png) · [Compact list](list-compact.png) · [Split preview](preview-wide.png)
