# CLAUDE.md

## MANDATORY: Angular 21 best practices, before writing any code

This app follows the same rules as `../example-angular-v2`: invoke the **`angular-architect`** skill
(`Skill(angular-architect)`) when it's available, and enforce modern **Angular 21**: standalone + **zoneless**,
**signals** (`signal` / `computed` / `effect`), new control flow (`@if` / `@for`), `inject()` over constructor DI,
`ChangeDetectionStrategy.OnPush`, Signal Forms, `@angular/aria`, Vitest. TypeScript strict.

## CRITICAL: components & styles — ngx-library FIRST, then Material, then hand-roll

1. **`@zerobias-org/ngx-library` first** — its `Zb*Component`s (`zb-simple-panel`, `zb-remote-table`,
   `zb-simple-list`, `zb-code-editor`, `zb-empty-state-container`, …), `.zb-*` classes and `--zb-*` tokens. See
   [docs/using-ngx-library.md](./docs/using-ngx-library.md) and
   `node_modules/@zerobias-org/ngx-library/docs/{COMPONENT_API,CSS_CLASSES,CSS_PROPERTIES}.md`.
2. **Angular Material** next (https://v21.material.angular.dev/).
3. **Hand-roll last**, still with `--zb-*` tokens. The 3D scene and the theme palettes are the deliberate exception:
   WebGL colours and fixed theme looks can't come from CSS tokens.

## The rest

Everything else — structure, how a floor plan loads, auth, build/deploy — is in **[AGENTS.md](./AGENTS.md)**.
