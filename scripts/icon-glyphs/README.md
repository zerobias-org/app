# Icon glyphs

Example glyphs for `node scripts/make-icon.mjs <app> --glyph <file>`: SVG elements, no `<svg>` wrapper, on the tile's
53.58 × 53.58 grid, inside the safe area (about 9 to 44.5). The script strokes them in the app's accent (1.75, round
caps and joins, no fill), so give shapes only: no `stroke`, `fill` or `class` attributes.

| File | Says | Used by |
| --- | --- | --- |
| `room-3d.svg` | a room in 3D: floor plans, physical space | physical-viewer, example-physical-viewer |
| `pipeline-heartbeat.svg` | connected steps over a heartbeat: pipelines and their health | pipeline-health |
| `person-check.svg` | a person with a check: access, reviews | access-review |
| `graph-status.svg` | a graph, one node sending live status | auditgraph-status |
| `code.svg` | code brackets: a code example | example-nextjs-v2 |
| `layers.svg` | stacked layers: a component library | example-angular-v2 |
| `message-heartbeat.svg` | a message bubble carrying a heartbeat: healthcare messages | hl7-analyzer |

Draw a generic shape for what the app does. Never another product's logo.
