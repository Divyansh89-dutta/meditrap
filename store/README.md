# store/

| File | Purpose |
|---|---|
| `ASO.md` | Strategy: keywords, screenshot plan, icon brief, ratings/retention, **in-app purchase compliance** |
| `aso/google-play.md`, `aso/apple-app-store.md` | Paste-ready listing text, English + Hindi |
| `privacy-policy.html`, `terms-of-service.html`, `refund-policy.html` | Legal pages (draft; fill every `[[FILL …]]`, get legal review, host on HTTPS) |
| `data-safety.md` | Google Data safety + Apple privacy-label answers |
| `app-review-notes.md` | Reviewer notes and demo accounts |
| `release-checklist.md` | Step-by-step release |
| `assets/` | Generated placeholder store icons |

```bash
npm run store:check        # character limits of every listing field
npm run store:check-fill   # count of unfilled [[FILL …]] markers (must be 0 to ship)
```
