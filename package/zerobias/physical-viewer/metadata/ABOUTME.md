# Physical Viewer

| | |
| --- | --- |
| **App name** | `physical-viewer` (its URL path: `/physical-viewer/`) |
| **Owner org** | `zerobias` |
| **Framework** | Angular (`@zerobias-com/zerobias-angular-client`, `@zerobias-org/ngx-library`) |
| **Status** | In development |

## What it does

Shows a boundary's floor plans and the physical things recorded on them (rooms, zones, doors and windows, assets,
objects and security devices) in 2D and 3D, straight from the boundary's AuditGraph, together with the open alerts on
them.

## Who it's for

People responsible for a site's physical security and compliance (facilities, security and compliance teams, and
auditors) who need to see where things are and which alerts apply to them, without reading raw graph data.

## Features

- **Boundaries → floor plans → viewer:** pick a boundary, then one of its floor plans.
- **2D and 3D** views of a plan, over its drawing, with an outline of everything on it, layers, a colour legend and
  themes.
- **Details:** select anything to see its full recorded data and the raw JSON.
- **Floors:** a carousel between a building's floors, stairs between them.
- **Alerts:** the open alerts on the selection, worst first; each opens with its severity, the fix, the alert bot that
  raised it, the controls it concerns and what those map to in the boundary's standards.
- **Room capture** (proof of concept): rough in a room's layout from photos, then correct it by hand.
- Runs inside the portal (deep links follow the portal URL) or on its own.

## Data it uses

Reads only; it changes nothing.

- Boundaries (`platformClient` boundary API) and each boundary's floor plans and objects (AuditGraph, GraphQL).
- Plan drawings (file service).
- Boundary alerts and alert bots, and the boundary's standards with their crosswalks (catalog).

It shows the data as recorded: it doesn't infer anything from the physical model (for example coverage gaps), because
the model may be incomplete or out of date.

## What an org needs

A boundary with at least one floor plan loaded into its AuditGraph (rooms, objects and so on, from a floor plan
pipeline). Alerts appear when the boundary has alert bots that raise them.

## Screenshots

Taken on CI's test data (TAC Test boundary), with a placeholder account in the header.

| | |
| --- | --- |
| `screenshots/01-floor-plans.png` | The floor plans, by boundary |
| `screenshots/02-plan-2d.png` | A plan in 2D, a room selected, its details |
| `screenshots/03-alerts.png` | The room's open alerts, worst first |
| `screenshots/04-alert-dialog.png` | An alert: the fix, the bot that raised it, its controls and what they map to |
| `screenshots/05-plan-3d.png` | The same plan in 3D |
| `screenshots/06-residence-3d.png` | A two-storey home in 3D, with the floor switcher |

## Contact

ZeroBias UI team.
