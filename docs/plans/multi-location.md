# Multi-store: second depot with its own stock

> **On hold (2026-12-07).** The owner's details are not final. This plan documents the direction; implement only after the owner confirms.

## Goal
The business opens a **second store**. It sells the **same products** to the **same clients** at the **same prices**, with the **same app design**. What differs is the **stock**: each store has its own stock, and the orders, offers, trucks (shipments) and sortings of a store change only that store's stock. A switch in the app selects the current store; its name is shown in the topbar and the sidebar.

## Status

| Phase | What | Effort | Status |
|---|---|---|---|
| 0 | Clickable mockup and owner questions | 0.5 day | ✅ Done 2026-11-25 (kept as design reference) |
| 1 | Foundation: store config, store switch, store name in the UI | 1 day | On hold |
| 2 | Data separation: `location_id` on stock, orders, shipments, sortings | 3–5 days | On hold |
| 3 | Stock transfer between stores | 1–2 days | On hold |
| 4 | Hardening and release | 2 days | — |

Total: about 1.5–2 weeks once the owner confirms.

## Decisions
- **2026-12-07:** The second store is **the same lumber business**, not a different one. Same products, same lumber grades (A/AB/B/T), same units, same clients.
- **2026-12-07:** **Prices are shared**: one price table for both stores.
- **2026-12-07:** **Same look** for both stores (the green design). Only the store name shows which store is active. No per-store colors or logo.
- **2026-12-07:** **Per store:** stock, orders and offers (they book stock from their store), shipments (a truck arrives at one store and adds AB stock there) and sortings.
- **2026-12-07:** New feature: **stock transfer** from one store to the other.
- **2026-11-25:** **Clients are shared** between stores. (Still valid.)
- **2026-11-25:** **Every approved user can switch**, like the language switch. No per-user store rights for now; the design allows adding them later. (Confirmed 2026-12-07.)
- **2026-11-25:** Work happens on `feature/instal-location` (off `develop`). The branch name is historical; rename it when work starts if wanted.
- ~~**2026-11-25:** The second location is TOM ProdCom Instal, selling different goods (plumbing), with its own theme and logo.~~ **Superseded 2026-12-07:** a misunderstanding, see above.

## Principles: no redesign, extend the existing architecture
The existing layers (pages → stores → services → Supabase, RPCs for multi-row writes, RLS with `private.is_approved()` / `private.is_admin()`) stay. "Store" (called *location* in code and database) is added as a new dimension:

1. **Location is data, not an `if`.**
   - A `locations` table in the database and a `LOCATIONS` config in the app.
   - Code never checks `location === 2`. If stores ever differ in what they can do (e.g. one store does no sorting), that is a **capability** in the config.
   - A third store then needs only a config entry and a row, not code changes.
2. **Additive database changes.**
   - New columns get `default 1` (the current store), so existing data, existing app versions and production keep working unchanged.
   - Nothing is renamed or dropped.
3. **Shared vs per store is explicit.**
   - Shared: `products`, `prices_new`, `clients`, users.
   - Per store: `stocks`, `orders` (+ `order_items` through their order), `shipments` (+ `shipment_items`), `stock_sortings`, `stock_adjustments`, `stock_transfers`.
4. **Stores react to the location.**
   - Stores that load per-store data reload in an `effect` on the current location, like they already do on `useAuthStore().id()`.
5. **Room for per-user store rights later.**
   - If the owner wants them, add a `user_locations` table and extend RLS. No schema rework needed.

## Regression checklist (must keep working)
Check this list at the end of Phases 1–4, for **store 1**. It must behave exactly as before, and nothing done in store 2 may change store 1's stock (except a transfer).

- [ ] Auth: 3-level guard (unauthenticated → `/auth`, unapproved → `/wait-to-approve`, non-admin on admin routes → `/offer`); approve and deny user (`deny_user`).
- [ ] Graded stock: T taken from A, products > 7 m only AB, M2 not tracked (`stockCategoryFor()` ↔ SQL `stock_category_for`).
- [ ] Shipment validation puts stock in as AB. Sorting moves AB to A, B or waste.
- [ ] Hand stock edit through `set_stock` writes `stock_adjustments`.
- [ ] Offer create, edit, convert to order (stock booking). Order items checks.
- [ ] Deleted orders give stock back. Restore works. The nightly pg_cron purge still runs.
- [ ] Pricing for PF / PJ, TVA reverse charge, delivery fee, voucher, paid amount.
- [ ] PDF of an offer or order (company data, totals).
- [ ] Orders: default sort order, filters, search, date filter.
- [ ] RO / HU: translations, `appDate` and `money` formats.
- [ ] Central API error toasts. PWA version reload.
- [ ] `npm run test:unit` and `npx ng test --watch=false` are green (run from `D:\`).

## Phase 0: Mockup ✅
The mockup was built for the earlier (wrong) idea of a plumbing business with a blue theme. It is **kept as a design reference** — some of its screens (for example the clients page) will be reused later — but it is **not** the target look for the store switch.

- [docs/mockups/location-switch.html](../mockups/location-switch.html): the built single file with logos embedded.
- [docs/mockups/location-switch.template.html](../mockups/location-switch.template.html): the source.
- `node docs/mockups/build-mockup.mjs` rebuilds the HTML from the template.
- `src/assets/images/logo-instal.png` came with the mockup; not used by the store switch.
- Still useful from the mockup: the switch in the topbar plus store cards in the sidebar, and the confirm-then-empty-cart behaviour when switching with a non-empty cart.

## Phase 1: Foundation (UI only, no data filtering yet)
- `src/app/core/models/locations.ts` holds the `LOCATIONS` config per store: id, code, i18n name key, PDF company-data i18n prefix (if the owner wants different data per store), `capabilities` (all on for both stores for now).
- `src/app/core/store/location.store.ts`: `currentLocation` signal, persisted to localStorage (key `selectedLocation`) like `LanguageService` does for the language. Uses `core/store/local-storage-sync.ts`.
- Topbar: store switch next to `LanguageSwitcherComponent`, showing the current store name. Sidebar: store cards.
- Switch with a non-empty cart: confirm dialog (reuse the shared dialog pattern), then clear the cart store.
- No theming changes: both stores use the existing colors.
- Tests: Vitest for the config helpers; component specs for the switch and topbar.
- Update CLAUDE.md (location store) and SPEC.md (new "Stores" section).

## Phase 2: Data separation
- Migration: a `locations` table (`smallint` id, code, name). RLS: read for `private.is_approved()`; write admin only. Seed store 1 (existing) and store 2.
- Migration: `location_id smallint not null default 1 references locations`, with indexes, on:
  - `stocks` — the unique key becomes `(product_id, category_id, location_id)`; seed store 2 rows with stock 0 for every product/grade that store 1 has.
  - `orders` (`order_items` follow their order), `shipments` (`shipment_items` follow theirs), `stock_sortings`, `stock_adjustments`.
  - **Not** on `products`, `prices_new`, `clients`.
- `private.adjust_stock`, the booking triggers, `set_stock`, the shipment-validate and sorting RPCs, and the order/offer create, replace and convert RPCs take or derive `location_id`, and only touch stock rows of that location.
- New products: the product-create path creates stock rows for **every** location.
- Services filter by the current location: `stocks.service.ts`, `orders.service.ts`, `shipments.service.ts`, `sortings.service.ts`, and the stock part of `ProductStore`. `products.service.ts` and `prices.service.ts` stay unfiltered.
- Stores (`ProductStore` stock, the order stores, the shipment store) reload in an `effect` on the location.
- `supabase/tests/` check: a booking in store 2 leaves store 1 stock unchanged.
- Apply to staging first. The default of 1 keeps `develop` working. Apply to production only right before the release.
- Rollback script in `supabase/rollbacks/`.

## Phase 3: Stock transfer
- Table `stock_transfers` (product, category, from/to location, qty, comment, created_by, created_at), read-only through the API.
- RPC `transfer_stock(product_id, category_id, from_location, to_location, qty, comment)`: `security definer`, checks `private.is_approved()` (or `private.is_admin()`, per the owner's answer), `search_path = public`. It lowers the source stock, raises the target stock and writes the transfer row in one transaction; it refuses when the source does not have enough free stock.
- UI: a "transfer" action on the product stock view (dialog: target store, grade, quantity, comment), and a transfer list in the history.
- Tests: Vitest for the client-side validation; a `supabase/tests/` check for the RPC.

## Phase 4: Hardening and release
- Go through the full regression checklist on staging, for both stores.
- Run `security-review` (RLS and RPC changes) and `code-review`.
- Run Supabase advisors on staging and production.
- Production migration, then merge the feature branch → `develop` → `main`.

## Open questions for the owner
1. What is the name of the second store (shown in the app and on the PDF)?
2. Does the offer/order PDF need different company data per store (address, phone, bank account, CUI)?
3. Should order and offer numbers be separate per store, or one sequence?
4. Does the admin need a combined view (both stores) on Orders, Offers, Deleted or stock?
5. Should the product page show only the current store's stock, or both stores side by side?
6. When the app opens: the last used store, or a default store per user?
7. Cart on switch: empty it (as in the mockup), or keep one cart per store?
8. Can one truck be split between the two stores, or does it always arrive at one?
9. Who may transfer stock between stores: every approved user, or admins only? Is a transfer immediate, or "in transit" until the other store confirms it?

## Log
- **2026-11-25:** Plan created for "TOM ProdCom Instal" (plumbing, own theme). Branch `feature/instal-location` created. Phase 0 mockup built and checked with headless Chrome screenshots. Instal logo added to assets.
- **2026-12-07:** Requirement corrected: the second location is a second store of the same business (same products, clients, prices and design; own stock, orders, shipments and sortings; stock transfer between stores). Plan rewritten. On hold until the owner confirms the details. Mockup kept as a design reference.
