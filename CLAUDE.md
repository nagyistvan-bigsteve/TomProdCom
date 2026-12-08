# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start          # dev server at http://localhost:4200 with live reload (uses the STAGING Supabase project)
npm run build      # production build → dist/tom-prod-com/browser/
npm test           # component specs, Angular unit-test builder + Vitest/jsdom (watch mode)
npx ng test --watch=false   # component specs once
npm run test:unit  # Vitest (pure business logic, *.vitest.spec.ts)
npm run watch      # development build in watch mode
```

Deployment is handled automatically by GitHub Actions (Firebase Hosting): push to `develop` → staging channel, push to `main` → live. Both workflows run on Node 24 and run `test:unit` and the component specs before building; a failing test stops the deploy. Angular 22 needs Node `^22.22` or `^24.15`.

**npm:** the global npm 11.2 crashes on this dependency tree (`Cannot read properties of null (reading 'edgesOut')`). Install with a newer npm, e.g. `npx npm@12 install`.

## Architecture Overview

Angular 22 PWA for lumber depot order management. Mobile-first, supports Romanian and Hungarian.

**Stack:** Angular 22 (standalone components, `@angular/build`; routes lazy-loaded with `loadComponent`) · NgRX Signals · Angular Material + Bootstrap 5 · Supabase (PostgreSQL + Auth + RLS) · Firebase Hosting

**Layered flow:**

```
features/ (pages & components) → feature stores → feature services → @core/services/supabase.service
```

### Folder Structure (`src/app/`)

```
core/          Singleton infrastructure (guards, models, auth, supabase client)
shared/        Reusable UI and utilities shared across features
features/      Self-contained feature slices (each owns pages, components, services, store)
app.routes.ts  Top-level route tree
app.config.ts  Angular providers
app.component  Shell with <router-outlet>, topbar, sidebar
```

Each folder has its own `CLAUDE.md` with detailed context. Read the relevant one before working in that area.

### TypeScript Path Aliases

```
@core/*      → src/app/core/*
@shared/*    → src/app/shared/*
@features/*  → src/app/features/*
```

Use these aliases for all cross-folder imports. Relative imports are only acceptable within the same directory.

### core/ — Singleton Infrastructure

- **`guards/`** — `authGuard` (3-level access control), `cuiValidator` (Romanian CUI)
- **`models/`** — all domain interfaces, enums, animations
- **`services/`** — `SupabaseService` (client), `AppVersionService` (force-reload on deploy), `PwaInstallService` (PWA prompt), `LanguageService` (RO/HU, owns the `selectedLanguage` localStorage key)
- **`store/auth-store.ts`** — global auth state (role, approved flag); persists to localStorage
- **`store/custom-features/with-busy/`** — reusable NgRX Signals async-loading pattern

### shared/ — Cross-Feature Reusables

- **`components/layout/`** — `TopbarComponent`, `SidebarComponent`, `LanguageSwitcherComponent`
- **`components/dialogs/`** — generic confirm-delete and confirm-restore dialogs
- **`directives/`** — `DecimalInputDirective`
- **`pipes/`** — `appDate` (dates in the UI language's format: RO `24.11.2026`, HU `2026.11.24`) and `money`; use them instead of `date: '...'` / ad-hoc `number:` formats for dates and amounts
- **`utils/`** — `NotificationService`, `filter.util`, `product.util`, `order-pdf-generator.util`

### features/ — Feature Slices

| Feature         | Routes                                                  | Owns                                   |
| --------------- | ------------------------------------------------------- | -------------------------------------- |
| `admin/`        | `/settings`, `/deleted`                                 | user approval, product/price admin     |
| `auth/`         | `/auth`, `/user`, `/wait-to-approve`, `/reset-password` | login, signup, account                 |
| `clients/`      | `/clients`                                              | client CRUD, client store              |
| `shipments/`    | `/shipments`, `/shipments/:id`                          | truck intake (AB), sorting progress    |
| `orders/`       | `/offer/*`, `/orders`, `/offers`, `/deleted`            | offer workflow, cart store, PDF        |
| `products/`     | `/products`                                             | catalog, stock, pricing, product store |

### Routing & Guards

`app.routes.ts` defines the route tree. `authGuard` enforces three levels:

1. Unauthenticated → `/auth`
2. Authenticated but unapproved → `/wait-to-approve`
3. Non-admin accessing admin routes → `/offer`

Admin-only routes: `/settings`, `/deleted`

### Order Creation Workflow

Multi-step flow under `/offer`:

- `/offer/client` → select customer (`features/orders/pages/select-client/`)
- `/offer/create` → build cart (`features/orders/pages/create-offer/`)
- `/offer/overview` → review and confirm (`features/orders/pages/offer-overview/`)

State held in `@features/orders/store/cart/` and `@features/orders/store/order/`.

### Domain Model

Key types in `@core/models/models` and `@core/models/enums`:

- **Units:** `BUC` (pieces), `M2`, `M3`, `BOUNDLE` (bundles — spelled with a U in the enum; do not rename)
- **Categories:** `A`, `AB`, `B`, `T` (quality grades; T = terrace)
- **Graded stock:** one `stocks` row per product and grade (A, B, AB). T is taken from A, products longer than 7 m have only AB, M2 is not tracked. Trucks enter stock as AB; a sorting moves AB into A/B/waste. Rule: `stockCategoryFor()` in `@shared/utils/stock.util` mirrors SQL `stock_category_for` (SPEC.md §6.5, §12)
- **ClientType:** `PF` (individual), `PJ` (company — different pricing rules)
- **Size:** `NORMAL`, `EXTRA`, `EXTRA2`, `UNDEFINED`

### Internationalization

Translations at `src/assets/i18n/ro.json` (Romanian) and `hu.json` (Hungarian). Language is persisted to localStorage. i18n URLs include a version query string for cache-busting (`?v={version}`).

### PWA & Versioning

`AppVersionService` checks the deployed version on startup and forces a full page reload when a new version is detected — this is intentional to flush the service worker cache. `ngsw-config.json` controls caching strategy (prefetch for app shell, freshness for i18n).

## Active Feature Plans

Multi-session features have living plans in `docs/plans/` (index: `docs/plans/README.md`). Before working on one, read its plan and continue with the first phase that is not done; at the end of a phase update its Status table and Log.

- `docs/plans/pre-location-cleanup.md` — pricing/cart bug fixes and consolidation before multi-location (branch `refactor/pre-location`, do first)
- `docs/plans/multi-location.md` — second store with the same products, clients, prices and design but its own stock, orders, shipments and sortings (branch `feature/instal-location`); on hold until the owner confirms
- `docs/plans/action-history.md` — admin-visible audit log of who did what (branch `feature/action-history`)

## Mandatory Rules

- **Read `SPEC.md` before every architectural change** (new component, service, store, route, database table, or any pricing/auth/stock logic).
- **When business logic changes, update `SPEC.md`** — reflect the new intended behavior before or immediately after implementing it.
- **Also update `CLAUDE.md`** if the change affects architecture, conventions, or the domain model summary.

## Skills & Plugins — use these

Before writing code, invoke the matching skill or plugin rather than working from memory.

### Skills

| Skill                              | When to invoke                                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `angular-developer`                | Any Angular component, service, store, routing, signals, forms, animations, DI, testing, or CLI work              |
| `supabase`                         | Any Supabase task: auth, database, RLS, edge functions, realtime, storage, migrations, debugging                  |
| `supabase-postgres-best-practices` | Before writing or changing anything in the Postgres database (schema, columns, indexes, RLS, triggers, functions) |
| `angular-material-design`          | Any component template, SCSS, or layout — spacing, typography, responsive breakpoints, Material component sizing  |
| `code-review`                      | After implementing a non-trivial change, before reporting it done                                                 |
| `verify`                           | To confirm a change works correctly in the running app                                                            |
| `security-review`                  | Any change touching auth, RLS, role logic, pricing, deletion, or sensitive operations                             |

Subagents for searching: use `explorer` (Haiku), not Explore.

### MCP Plugins

| Plugin           | When to use                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `context7`       | Fetch current docs for Angular, Supabase, RxJS, NgRx, Material, or any third-party library before writing library-specific code |
| `supabase` (MCP) | Inspect schema, run migrations, query logs, manage branches, execute SQL directly against the project                           |

## Layout & Styling System

### App Shell Layout

`app.component` wraps all authenticated pages in `<main class="app-content">`. This element:
- `padding-top: 56px` — clears the fixed topbar (`height: 56px`)
- `height: 100vh; display: flex; flex-direction: column` — lets child pages fill remaining height
- On desktop (≥960px): gains `margin-left: 280px` when `[class.sidebar-open]` is active, shifting content clear of the persistent sidebar

Page component `:host` selectors use `flex: 1` (not `height: 100%`) to fill the shell:
```scss
:host {
  flex: 1;
  min-height: 0;          /* required — see flex scroll trap below */
  display: flex;
  flex-direction: column;
  overflow: hidden;        /* or overflow: auto if the page itself scrolls */
  background-color: rgb(57, 72, 60);
}
```

> **Flex scroll trap — read this before adding internal scroll to any page:**
> Flexbox items default to `min-height: auto`, which lets a flex child grow to its full content size even when `flex: 1` is set. Without `min-height: 0` on every flex item in the chain, `overflow-y: auto` on a child element has no bounded height to scroll within — the element just expands to fit its content and the *parent* scrolls instead. Every `:host` that sits inside a flex column must declare `min-height: 0`. Similarly, any internal scrollable region (e.g. a list or table body) inside a flex column must also declare `min-height: 0` to be properly bounded.
>
> The same trap occurs when mixing `display: grid` inside a flex item: make the grid the scroll container's *child* (inner wrapper), not the scroll container itself, to keep separation of concerns clean.

### Topbar & Sidebar

- **Topbar** (`app-topbar`): `mat-toolbar`, `position: fixed` on `:host`, height `56px`, z-index 900.
- **Sidebar** (`app-sidebar`): `position: fixed; top: 56px; height: calc(100vh - 56px)`, z-index 800. On mobile it overlays with a backdrop; on desktop (≥960px) the backdrop is hidden via CSS so the sidebar acts as a persistent drawer — content shift is handled by `.sidebar-open` on `app-content`.

### Breakpoints

Breakpoint mixins live in `src/_breakpoints.scss`. Component SCSS files import them via:
```scss
@use 'breakpoints' as *;
```
This works because `angular.json` sets `stylePreprocessorOptions.includePaths: ["src"]`.

| Mixin | Min-width | Use for |
|---|---|---|
| `@include sm` | 600px | Tablet portrait |
| `@include md` | 960px | Tablet landscape / desktop |
| `@include lg` | 1280px | Large desktop |

Always write **mobile styles first**, then override with `sm`/`md`/`lg` blocks.

### Spacing Tokens

CSS custom properties in `styles.scss `:root``, available in all components without importing:

```
--space-1: 4px   --space-2: 8px   --space-3: 12px  --space-4: 16px
--space-6: 24px  --space-8: 32px  --space-12: 48px
```

Use `var(--space-N)` in `.scss` files. Bootstrap `p-*`/`gap-*` utilities are acceptable in templates (`p-3` = 12px, `p-4` = 16px).

### `mat-form-field` on dark backgrounds

`mat-form-field[appearance="outline"]` uses Material's default dark label/input colors. On pages with a dark background (`rgb(57, 72, 60)`), you must explicitly restyle the field. Use **both** CSS custom properties (for proper theming) and `::ng-deep` MDC class overrides (for reliability across Material versions):

```scss
// On the .field-class element (CSS custom properties cascade into the component)
.my-field {
  --mdc-outlined-text-field-label-text-color: rgba(255, 255, 255, 0.65);
  --mdc-outlined-text-field-hover-label-text-color: rgba(255, 255, 255, 0.85);
  --mdc-outlined-text-field-focus-label-text-color: white;
  --mdc-outlined-text-field-input-text-color: white;
  --mdc-outlined-text-field-outline-color: rgba(255, 255, 255, 0.35);
  --mdc-outlined-text-field-hover-outline-color: rgba(255, 255, 255, 0.65);
  --mdc-outlined-text-field-focus-outline-color: white;
  --mdc-outlined-text-field-caret-color: white;
}

// ::ng-deep MDC class overrides as fallback
::ng-deep {
  .my-field {
    .mdc-floating-label, .mat-mdc-floating-label { color: rgba(255, 255, 255, 0.65); }
    .mdc-text-field--focused .mdc-floating-label { color: white; }
    input.mdc-text-field__input { color: white; caret-color: white; }

    .mdc-text-field--outlined:not(.mdc-text-field--disabled) .mdc-notched-outline__leading,
    .mdc-text-field--outlined:not(.mdc-text-field--disabled) .mdc-notched-outline__notch,
    .mdc-text-field--outlined:not(.mdc-text-field--disabled) .mdc-notched-outline__trailing {
      border-color: rgba(255, 255, 255, 0.35);
    }
    .mdc-text-field--outlined.mdc-text-field--focused .mdc-notched-outline__leading,
    .mdc-text-field--outlined.mdc-text-field--focused .mdc-notched-outline__notch,
    .mdc-text-field--outlined.mdc-text-field--focused .mdc-notched-outline__trailing {
      border-color: white;
    }
  }
}
```

See `clients.component.scss` and `products.component.scss` for live examples.

### `mat-button-toggle-group` on dark backgrounds

Apply `::ng-deep` to style the toggle group and individual toggles:

```scss
::ng-deep {
  .my-toggle.mat-button-toggle-group { border-color: rgba(255, 255, 255, 0.25); }
  .my-toggle .mat-button-toggle { flex: 1; background: rgba(0,0,0,0.15); color: rgba(255,255,255,0.7); }
  .my-toggle .mat-button-toggle-button { width: 100%; }
  .my-toggle .mat-button-toggle-checked { background: rgba(255,255,255,0.18); color: white; font-weight: 600; }
}
```

### `mat-icon` on white backgrounds (dialogs, auth cards, any white surface)

The global theme in `styles.scss` sets `mat.icon-overrides(color: white)` so all icons are white by default — correct for the dark-green app shell but invisible on any white surface. Override with a component-scoped class applied **directly on `<mat-icon>`**:

```scss
.dialog-icon-dark    { color: rgba(0, 0, 0, 0.54); }  // neutral icons (close, edit)
.dialog-icon-danger  { color: rgb(134, 2, 2); }        // destructive icons (delete)
.field-icon          { color: rgba(0, 0, 0, 0.45); }   // form field prefix/suffix icons
```

For a `mat-icon-button` on a white surface (e.g. a `matSuffix` button in a form field), the button token alone is **not** enough: the global `icon-overrides(color: white)` colours `<mat-icon>` directly, which beats the colour it would inherit from the button. Set the token on the button **and** a colour class on the `<mat-icon>`; give the disabled state its own colour:

```scss
.my-icon-btn {
  --mat-icon-button-icon-color: rgba(0, 0, 0, 0.45);
}
.my-icon { color: rgba(0, 0, 0, 0.45); }            // on <mat-icon class="my-icon">
.my-icon-btn:disabled .my-icon { color: rgba(0, 0, 0, 0.26); }
```

Live examples: `auth/components/login/` (`.visibility-btn` + `.field-icon`), `clients/components/add-client/` (`.anaf-btn` + `.anaf-icon`).

### Dark-green `mat-flat-button` (brand submit button)

Use these CSS custom properties to create the app-branded dark-green filled button. Set them on the button element's class; they cascade into the Material component:

```scss
.submit-btn {
  height: 48px;
  font-size: 1rem;
  font-weight: 600;
  border-radius: 8px;
  --mdc-filled-button-container-color: rgb(57, 72, 60);
  --mdc-filled-button-label-text-color: white;
  --mdc-filled-button-disabled-container-color: rgba(57, 72, 60, 0.3);
  --mdc-filled-button-disabled-label-text-color: rgba(255, 255, 255, 0.5);
}
```

See `auth/components/login/login.component.scss` for the live example.

### Anti-patterns (do not use)

- `height: 92vh` / `max-width: 96vw` — use flex `flex: 1` and `max-width` with `margin: 0 auto`
- `height: 100%` on page `:host` — use `flex: 1` instead
- `flex: 1` without `min-height: 0` on `:host` — causes the whole page to scroll instead of the intended inner element (see flex scroll trap above)
- Bootstrap `fs-*` for text sizing — use Material type classes (`mat-body-medium`, `mat-title-large`, etc.)
- Random `px` padding values — use `var(--space-N)` or Bootstrap utilities
- Component-scoped `tr.detail-row { height: 0 }` in Material table SCSS — Angular Material creates table rows through its own `ViewContainerRef`; they may not receive the component's `_ngcontent` scoping attribute. Use `::ng-deep tr.detail-row { height: 0 }` instead.
- Observable subscriptions (e.g. `formControl.valueChanges.subscribe(...)`) without `takeUntilDestroyed(this.destroyRef)` — if the component is navigated away from and back, old subscriptions accumulate and fire alongside new ones.

## Key Conventions

- All components are **standalone** (no NgModules)
- Prefer **Signals** over RxJS for new state; use RxJS only for async data fetching
- **Supabase errors:** supabase-js resolves with `{ data, error }` and never rejects. Services must not turn a failed query into an empty result — unwrap with `unwrapResult()` from `@core/services/supabase-result.util` (Observables) or check `error` and return `false`/`null` (Promises). The caller ends its loading state and keeps user input (cart, form) on failure.
- **Error toasts are central:** `SupabaseService` reports every failed data request (`apiFailures$`), and `AppComponent` shows one translated toast for it via `apiErrorKey()` in `@core/services/api-error.util` (no permission, duplicate, still in use, no connection, otherwise load/save error). Do not add generic "load failed / save failed" toasts at call sites — they would replace the more specific central message. A call site may still show a domain-specific message (e.g. duplicate client code); guard a general one with `hasSpecificApiMessage(error)` so it does not replace a more precise central message. A new error category needs a key under `SNACKBAR.API` in both `ro.json` and `hu.json`.
- **Writes that touch more than one row or table** (order + items [+ the offer it replaces], client + phones, role + `admin_users`, deny user = profile + `auth.users` via `deny_user`, shipment validate + stock, sorting + stock, hand stock edit + audit row via `set_stock`) are Postgres functions called with `.rpc(...)`, so they succeed or fail as a whole. `stocks`, `shipments`, `shipment_items`, `stock_sortings` and `stock_adjustments` are read-only through the API (`stocks` changes only through `security definer` functions: booking triggers via `private.adjust_stock`, `set_stock`, the shipment and sorting RPCs): their RPCs are `security definer` and check `private.is_approved()` themselves (see `20261123180000_graded_stock_hardening.sql`); follow that pattern when a table must only change through its functions. Rollbacks undo in reverse migration order; each graded-stock rollback refuses to run while a later migration is still in place. Their SQL lives in `supabase/migrations/` and must be applied to both the staging and the production project before the app code that calls them is deployed. Migration files are named `YYYYMMDDHHMMSS_name.sql` (UTC; when applied through the Supabase MCP, use the version it records), so their order is the filename order. Emergency undo scripts live in `supabase/rollbacks/`, never in `migrations/`. The base tables predate the migrations: `supabase/schema/baseline.sql` + all migrations rebuild an empty database (see `supabase/README.md`, which also lists the known staging/production differences). Before and after changing an order, stock or user function, run the staging check scripts in `supabase/tests/` (they roll back; every line must say `ok`). Pin `search_path = public` in new functions — the existing `order_items` triggers use unqualified table names.
- **Edge Functions** live in `supabase/functions/` (list and deploy steps in `supabase/README.md`). Use one only when the browser cannot do the call itself (e.g. `anaf-cui`: ANAF sends no CORS headers). A function must check the caller like RLS does (signed in and approved) and must be deployed to staging and production before the app code that calls it. Its calls do not go through `apiFailures$`, so the call site shows its own message.
- **RLS:** no table is readable or writable without a signed-in, approved user (`private.is_approved()`); admin-only operations check `private.is_admin()`. See `SPEC.md` §24 "Policy model". When only one column of a row is restricted (e.g. `orders.deleted_at`: orders admin-only, offers anyone), guard it with a `before update of <column>` trigger like `private.guard_order_deletion` — an UPDATE policy cannot tell which columns change. Scheduled database work (the nightly purge of deleted orders) runs through pg_cron, never as a side effect of opening a page. A new table needs explicit policies using these helpers — never `using (true)`. Root stores that load data on init must do it in an `effect` on `useAuthStore().id()` / `approved()` (see `ProductStore`), not unconditionally, or they stay empty after a sign-in.
- `withBusy()` counts calls in flight (`setBusy()` / `setIdle()` must be paired); `isBusy()` stays true until every overlapping call has finished.
- `SPEC.md` in the repo root is the authoritative business requirements document — consult it for domain rules (pricing logic, stock semantics, approval flow, etc.)
- **Unit tests**: Every bug fix or new feature that touches pricing, cart, or core business logic must include a matching Vitest test in a `<module>.vitest.spec.ts` file. Run with `npm run test:unit`. Angular component behaviour is covered by the component specs (`npm test`: Angular unit-test builder running Vitest in jsdom; use `vi.fn()`, not Jasmine spies); most are still only "should create". `src/test.ts` (the builder's `setupFiles` entry) gives every spec the app-wide providers (translate, router, animations, HTTP testing, a dummy `MatDialogRef` / `MAT_DIALOG_DATA`, and an offline `SupabaseService` whose every request succeeds with no rows), so a spec only adds what is specific to its component. Specs never reach a real Supabase project; a spec that needs data or an error provides its own `SupabaseService`. The component run excludes `*.vitest.spec.ts`; `npm run test:unit` runs those. A spec file must contain at least one test (Vitest fails an empty file). The `Window.__APP_VERSION__` typing lives in `src/globals.d.ts` so both builds see it. When you work on a new feature in a component or a new business logic or a bigger bug fix, you should extend the existing test files with new testcases. Pure helper functions must be exported so they can be tested without Angular DI.
