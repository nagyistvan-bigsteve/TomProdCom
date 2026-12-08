# features/clients/

Client (customer) management. The selected client is held in `ClientStore` and persists across the offer workflow.

## components/

### `add-client/` — create or edit a client

Used both as a standalone page section and as an embedded form in the offer workflow (`select-client` page uses it with `[withoutForwardButton]="true"`).

- `@Input() withoutForwardButton: boolean` — hides the "continue to offer" navigation button. Always set to `true` when embedded in `select-client-page`, which owns its own Continue bar.
- **Card width:** `mat-card` uses `class="w-100 p-3"` (Bootstrap `w-100`). The surrounding container — whether the `/clients` page content area or the `form-panel` column in `select-client-page` — provides the horizontal padding, so the card itself does not need margin offsets. Do not add `mx-3` back.
- Form groups: `name`, `type` (PF/PJ), `address`, `code`, `other_details`, plus a `phones` FormArray.
- Validation:
  - PF clients: `code` must be exactly 13 digits.
  - PJ clients: `code` must pass `cuiValidator()` (Romanian CUI format and check digit), unless the "foreign client" mode is enabled.
  - Phone: pattern allows international formats.
  - `code` must be unique (validated async via `uniqueClientCodeValidator()`).
- When `clientStore.isClientSelected()` is true on init, the form pre-fills with the selected client's data (edit mode).
- `addOrUpdateClient()`: if no client is selected → calls `clientStore.addClient()` which inserts the client AND auto-selects it; otherwise calls `clientStore.updateClient()`.
- TVA checkbox: only enabled/visible for PJ clients. Its value feeds into `client.tva`.
- **ANAF lookup** (SPEC.md §6.2): a `matSuffix` search button on the `code` field, shown when `showAnafLookup` (PJ, not foreign), enabled when `canLookupAnaf` (valid CUI, not busy). `lookupAnaf()` calls `AnafService.lookup()` and applies `anafPrefill()` from `utils/anaf.util.ts` (sets name, address, first phone and TVA to exactly ANAF's values; clears a field ANAF has no value for). `CLIENT_PHONE_PATTERN` in the same file is the phone validator pattern. Failures show a toast and leave the form usable.

## services/ — ANAF

- `anaf.service.ts` — `lookup(cui)` invokes the `anaf-cui` Edge Function (`supabase/functions/anaf-cui/`). Edge Function calls are not part of the central `apiFailures$` toasts (only `/rest/v1/` is), so the component shows its own message. Keep `AnafCompany` in `utils/anaf.util.ts` in sync with the function.

### `client-details/` — read-only client summary widget

Shows the selected client's name, type badge (PF/PJ), code, address, phones, and other details.

Used as an inline sidebar in the offer workflow (`/offer/overview`). Has a "Change" button that navigates to `/offer/client` so the user can swap the selected customer.

### `client-history/` — past orders for a client

Fetches and displays past orders for the currently selected client via `OrdersService.getClientOrders(clientId)` on each `clientStore.client()` change.

**Navigation when an order is clicked:**
1. Navigates to `/orders?orderId=<id>&fromHistory=true`.
2. The orders page sees `orderId`, skips the table view, and opens order details for that order directly.
3. When the user dismisses the detail view, `location.back()` returns them to `/clients` (instead of showing the orders table, which is the default back behavior).

## pages/

### `clients/` — main client list

- Searchable autocomplete filters clients by name (diacritic-insensitive).
- `selectClient(client)` calls `clientStore.setClientId(client.id)`.
- `showClientHistory` and `showClientDetails` signals toggle the detail panels below the search field. A `mat-button-toggle-group` tab bar switches between the two views.
- **Auto-tab on selection:** an `effect` watches `isClientSelected()`. When a client is first selected and neither tab is active, it auto-activates the history tab. When the client is cleared, both signals reset to `false`. The effect uses `untracked()` to read the current tab signals without creating extra reactive dependencies.
- **Layout:** `:host` uses `overflow-y: auto` (whole page scrolls); content is centered at `max-width: 720px` on desktop (`@include md`).
- **`mat-form-field` on dark background:** the search field uses `--mdc-outlined-text-field-*` CSS custom properties plus `::ng-deep` MDC class overrides (see root CLAUDE.md) to ensure label and input text are white on the dark green background.

## services/

- `client.service.ts` — Supabase CRUD for `clients` + `client_phones` tables; returns RxJS Observables.

**Phone update strategy:** full-replace — when updating a client, **all existing phone rows are deleted** and the new array is inserted. There are no partial updates. Client and phones are written in one transaction by the `add_client_with_phones` / `update_client_with_phones` database functions, so a failure cannot leave a client without its phones. A duplicate `code` still surfaces as Postgres error `23505`, which `ClientStore.addClient` maps to the "duplicate" message.

## store/

NgRX Signals store. Persists the selected client across the offer workflow.

- `client.store.ts` — main store with entity collection and `withBusy`
- `client.slice.ts` — state shape (`currentClientId: number`, `-1` = nothing selected)
- `client.updaters.ts` — pure `updateCurrentClientId()` updater

**Key computed signals:**

| Signal | Returns |
|--------|---------|
| `client()` | Full `Client` object for the current selection; typed `Client | undefined` — handle "nothing selected" |
| `isClientSelected()` | `true` if `currentClientId !== -1` |
| `isClientPJ()` | `true` if selected client type is PJ (2) |

## Client type and pricing

Client type (`PF` / `PJ`) alone does not change prices. What triggers price adjustments is the `tva` boolean on a PJ client:

- `tva = true` → reverse-charge VAT ("Taxare inversă fără TVA"); triggers price reductions for M3 (−100 RON/m³) and BUNDLE (−5 RON/bundle) products.
- `tva = false` or client is PF → no automatic adjustment.

See SPEC.md §10.3 for the exact TVA discount amounts and SPEC.md §6.2 for the full client field description.

## Address fields

Clients have one address field:

- `address` — billing / main address

`delivery_address` belongs to the **Order** record (not the Client). An order's `delivery_address` defaults to the client's billing `address` if not overridden. See SPEC.md §6.6 for the order field definition.
