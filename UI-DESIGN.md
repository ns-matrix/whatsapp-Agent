# NX Agent Hub workspace UI
## Design system
| Role | Value |
|---|---|
| Workspace background | #f4f6f4 |
| Surface | #ffffff |
| Navigation | #162b24 |
| Primary action | #156e50 |
| Main text | #172b24 |
| Secondary text | #53665e |
| Border | #dfe6e1 |
| Control radius | 8px |
| Panel radius | 12px |
| Minimum standard control height | 38px (40px on small screens) |

System fonts avoid an external asset dependency. Navigation uses named, real screen destinations grouped by purpose. Buttons distinguish primary actions from secondary/utility actions; disabled actions remain disabled rather than suggesting a clickable state.

## Responsive workflow
- Wide screens (1280px and above): conversation list, chat and optional customer inspector.
- Medium screens: paired list and chat; inspector opens over the inbox.
- Small screens (760px and below): list then chat, with a back button; customer inspector is dismissible.
- Memory, Lab, forms and metric grids collapse progressively. Data tables scroll inside their own container on narrow screens.
- Keyboard focus indicators, input labels, accessible named icon buttons, Escape dismissal and reduced-motion support are kept. Failed AI responses show diagnostic state; successful execution details can be expanded.
- Conversation and model-run indexes are memoized per state refresh to avoid repeated full-list scans.

## Verification
Run `npm run build`, `npm test`, then `python test/ui-smoke.py` with Python Playwright and Chromium installed. Smoke tests use a temporary database, mocked model and dry run mode. Actual browser rendering still needs visual verification.
