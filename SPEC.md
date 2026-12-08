# TomProdCom — Application Specification

> **Purpose:** This document is the source of truth for understanding, extending, refactoring, and maintaining the TomProdCom application.
>
> **Primary audience:** AI coding agents (especially Claude Code), developers, and maintainers.
>
> **Rule:** Read this file before making non-trivial changes to the application. When the existing implementation conflicts with this specification, do not silently choose one: identify the conflict, determine whether the specification or implementation is authoritative, and update the specification when the intended behavior changes.

---

## 1. Project Overview

TomProdCom is a business application for employees of a lumber/timber depot.

The application allows employees to manage:

- customers;
- products and inventory;
- offers;
- orders;
- pricing and special pricing;
- user accounts and approvals.

The application is primarily used from mobile phones in the depot and is implemented as a **mobile-first Progressive Web App (PWA)** but a tablet and desktop design is needed also.

The core workflow is:

```text
User authentication
        ↓
User approval
        ↓
Start / Offer
        ↓
Select products
        ↓
Set quantity + category (quality grade)
        ↓
Select / create customer
        ↓
Review offer
        ↓
Save offer/order
        ↓
Offer can be transformed into an order
        ↓
Order management
        ↓
Delivery
```

The application must make it possible to create and manage an order quickly from a phone while still providing enough flexibility to modify products, quantities, customers, descriptions, and prices.

---

## 2. Product Goals

### 2.1 Primary goals

1. Make order creation fast and intuitive.
2. Make the application usable on a phone with minimal friction.
3. Make stock and order information easy to inspect.
4. Give administrators a clear overview of users, orders, and inventory.
5. Keep business rules centralized and predictable.
6. Support Romanian and Hungarian throughout the application.
7. Provide a foundation for multiple warehouses.
8. Make the codebase understandable and maintainable by both humans and AI agents.

### 2.2 UX principles

The application should be:

- modern;
- intuitive;
- fast;
- mobile-first;
- touch-friendly;
- visually consistent;
- forgiving of user mistakes;
- optimized for repetitive depot workflows.

Common actions should require as few interactions as reasonably possible.

The UI must not sacrifice usability for architectural purity.

---

## 3. Technology Stack

### Current stack

- Angular 19
- TypeScript
- Angular Material
- Supabase
- Supabase Authentication
- Supabase database/PostgreSQL
- Supabase Row Level Security (RLS)
- PWA / Angular Service Worker
- Signals
- SignalStore where appropriate
- Standalone Angular components
- `inject()` dependency injection
- Angular routing
- Angular internationalization through `TranslateService`, translation files, and the translate pipe

### Planned upgrades

- Angular 21 upgrade
- Improved desktop and tablet layout
- Multi-warehouse support
- New-stock / ordered-stock functionality
- Improve stock updates
- Improved delivery-status management

The Angular upgrade should be performed as a controlled migration. Do not combine a major framework upgrade with unrelated large-scale architectural changes unless explicitly requested.

---

# 4. Architectural Principles

## 4.1 General

Prefer simple, explicit, maintainable solutions over unnecessary abstractions.

Before introducing a new abstraction, inspect whether an equivalent pattern already exists.

Do not create multiple competing patterns for the same problem.

For example, if an existing feature uses a SignalStore for shared state, a new feature should not introduce an unrelated custom state-management pattern without a strong reason.

## 4.2 Angular

Use modern Angular conventions:

- standalone components;
- `inject()`;
- Signals where they improve local/reactive state;
- SignalStore for appropriate feature/application state;
- Angular Router;
- Angular Material where appropriate;
- typed forms;
- reusable components for genuinely reusable UI.

Avoid unnecessary:

- inheritance;
- global mutable state;
- deeply nested component communication;
- duplicated HTTP/database logic;
- duplicated business rules;
- large "god components".

## 4.3 Supabase

All backend/database communication goes through Supabase.

Supabase is responsible for:

- authentication;
- database access;
- authorization through RLS;
- persistence;
- database functions/RPCs where appropriate.

Do not introduce a separate backend service unless explicitly requested.

Do not trust frontend role checks as a security mechanism.

Frontend guards improve UX; **Supabase RLS is the actual security boundary**.

## 4.4 Business logic

Business rules should not be scattered across templates.

Prefer:

```text
UI
 ↓
Component / feature state
 ↓
Domain/service/store logic
 ↓
Supabase
```

Business rules that affect security, pricing, permissions, stock, or data integrity should be enforceable independently of the UI.

---

# 5. Authentication and Authorization

## 5.1 Roles

There are two application roles:

- `user`
- `admin`

### User

An approved user can perform normal depot operations:

- view/create/edit offers;
- view/create/edit orders where permitted;
- manage customers;
- view products and stock;
- use the application workflows.

### Admin

An admin has all user permissions plus administrative capabilities:

- approve new users;
- deny new users;
- upgrade a user to admin;
- downgrade an admin to user;
- delete/restore administrative records where permitted;
- manage administrative settings;
- manage product/pricing configuration.

Admins must not be able to accidentally remove their own ability to administer the application without an appropriate safeguard.

---

## 5.2 User approval

A newly registered account is not automatically an approved application user.

The lifecycle is:

```text
Sign up
   ↓
Account created
   ↓
approved = false
   ↓
Wait-to-approve page
   ↓
Admin approves
   ↓
User can access protected application
```

The user approval state is separate from authentication.

A user may be successfully authenticated by Supabase but still be unable to access protected application functionality.

An unapproved user who signs in stays signed in and lands on the wait-to-approve page, so its refresh button works in any tab or device. RLS gives them no data (§24). That page shows no menu or sidebar, only refresh and log out.

An admin who **denies** a waiting user erases that user completely: profile and Supabase sign-in account (`auth.users`), at once, through `deny_user` (security definer, admin only, refuses an approved user and the caller themselves). The same email can sign up again. Approve, deny, promote and demote each ask for confirmation and confirm with a toast.

A denied user's open tab still holds a valid token until it expires. When the app finds no profile behind a session (refresh on the wait-to-approve page, startup, sign-in), it signs that session out and opens `/auth`; the wait-to-approve page says the account was denied (`AUTH.WAIT_TO_APPROVE.ACCOUNT_REMOVED`).

---

## 5.3 Public routes

The following routes do **not** require application approval:

- `/auth`
- `/wait-to-approve`
- `/reset-password`

The reset-password route is special and should only be accessible through a valid password-reset flow.

---

## 5.4 Protected routes

All normal application functionality requires:

1. authenticated user;
2. approved user.

Admin-only operations additionally require:

3. admin role.

Route guards should reflect these requirements.

Auth state cached in the browser (localStorage) is only a startup hint. On startup the app verifies the Supabase session; if Supabase reports that there is no session, the cached state is cleared and the user is sent to `/auth`. If the check itself fails (for example offline), the cached state is kept so the app stays usable.

The frontend must never be considered the final authorization layer.

---

# 6. Core Domain Model

The exact database schema is defined by the Supabase project. The conceptual domain is described below.

---

## 6.0 Core Enumerations

These enum values are used throughout the application. The TypeScript source of truth is `src/app/core/models/enums.ts`.

### Unit types (`Unit_id`)

| Value    | ID  | Meaning                                                                                                                          |
| -------- | --- | -------------------------------------------------------------------------------------------------------------------------------- |
| `BUC`    | 1   | Individual pieces (linear/count unit)                                                                                            |
| `M2`     | 2   | Square metres                                                                                                                    |
| `M3`     | 3   | Cubic metres (volume)                                                                                                            |
| `BUNDLE` | 4   | Bundle of pieces (typically 10 pieces); spelled `BOUNDLE` in the TypeScript enum — do not rename without a coordinated migration |

`UNDEFINED = 0` exists as a TypeScript guard/default value only. No real product uses it.

### Category / quality grade (`Category`)

Category represents the **quality grade** of a product (or of a specific line item within an order).

| Value | ID  | Meaning                 |
| ----- | --- | ----------------------- |
| `A`   | 1   | Premium grade           |
| `AB`  | 2   | Standard grade          |
| `B`   | 3   | Board / secondary grade |
| `T`   | 4   | Terrace (sorted from A) |

A single product may be sold at different quality grades. The category determines which price row applies, and which stock grade the item is taken from (see §6.5).

### Size (`Size_id`)

Size represents a **dimension / length tier** for the same product type.

| Value       | ID  | Meaning                  |
| ----------- | --- | ------------------------ |
| `NORMAL`    | 0   | Standard length          |
| `EXTRA`     | 1   | Longer variant           |
| `EXTRA2`    | 2   | Longest variant          |
| `UNDEFINED` | 3   | No specific size variant |

### Client type (`ClientType`)

| Value | ID  | Meaning                                       |
| ----- | --- | --------------------------------------------- |
| `PF`  | 1   | Persoană fizică — natural person / individual |
| `PJ`  | 2   | Persoană juridică — legal entity / company    |

---

## 6.1 User

A user should conceptually contain:

- authentication identity;
- display/profile information;
- role;
- approval status;
- creation/update information.

The displayed user name (sidebar header, user page) comes from `profiles.name`, which is the source of truth. If it is empty, the app falls back to the `name` in the Supabase Auth user metadata, then to the email. These fallbacks are for display only and are never used for authorization.

Relevant states include:

```text
authenticated + unapproved
authenticated + approved user
authenticated + approved admin
```

---

## 6.2 Customer

A customer is either `PF` (persoană fizică — individual) or `PJ` (persoană juridică — legal entity/company). See section 6.0 for enum values.

### Fields

| Field           | Type           | Notes                                    |
| --------------- | -------------- | ---------------------------------------- |
| `type`          | `ClientType`   | PF or PJ                                 |
| `name`          | string         | Required; must be non-empty              |
| `address`       | string \| null | Billing / main address                   |
| `code`          | string \| null | Company registration or tax code; unique. A Romanian PJ's CUI (2–10 digits, optional `RO`) must have a valid check digit (key 753217532; `isValidCui()` in `@core/guards/cuiValidator`). Lowercase and spaces are accepted ("ro 31241122") and saved normalised ("RO31241122", `normalizeCui()`); the duplicate check compares normalised codes. An invalid CUI or CNP shows an error text under the field |
| `other_details` | string \| null | Free-form extra information              |
| `tva`           | boolean        | Reverse-charge VAT flag (see below)      |
| `client_phones` | array          | One or more phone numbers with labels    |

### ANAF lookup (Romanian companies)

For a PJ client that is not marked foreign, a search button next to the CUI field looks the company up in ANAF's public register (VAT-payer web service, through the `anaf-cui` Edge Function; ANAF cannot be called from the browser). The button is enabled only for a CUI with a valid check digit.

- Pressing the button means "take ANAF's data": `name` (company name), `address` (ANAF's fiscal address) and the **first phone** get exactly ANAF's values, also when the form already has data. A field ANAF has no (usable) value for is **cleared**, so an older value can never pass for ANAF data; the required-field check then shows the user what to type.
- The `tva` box follows ANAF's VAT registration (ticked for a VAT payer, unticked otherwise).
- Everything stays editable; nothing is saved until the user saves.
- ANAF's phone is used only when it passes the phone check after cleanup (first of several numbers; "/" and "." inside the number removed); otherwise the first phone is cleared. ANAF's phone is often empty.
- When the lookup fails (not found, ANAF unavailable) the form is left unchanged.
- A company that ANAF marks **inactive** is still filled in, with a warning.
- Not found, or ANAF unavailable (timeout 8 s), shows a message; the form stays usable and the data can be typed by hand. Saving never depends on the lookup.
- Only signed-in, approved users can use the lookup. Not offered for PF (no public register for a CNP).

### TVA (reverse-charge VAT)

The `tva` field is only meaningful for PJ clients.

When `tva = true`, the client operates under reverse-charge VAT ("Taxare inversă fără TVA"):

- Prices for **M3** products are reduced by **100 RON per m³**.
- Prices for **BUNDLE** products are reduced by **5 RON per bundle**.
- **BUC** and **M2** products are unaffected.
- When saving an offer/order, the comment field is automatically prepended with `"Taxare inversa - fără TVA"`.

This rule is applied in the price-lookup logic and must not be duplicated across components. See section 10 for the full pricing model.

---

## 6.3 Product

A product represents an item sold by the depot.

### Fields

| Field            | Type      | Notes                                                                              |
| ---------------- | --------- | ---------------------------------------------------------------------------------- |
| `name`           | string    | Unique product name                                                                |
| `unit_id`        | `Unit_id` | BUC, M2, M3, or BUNDLE — determines the price-calculation formula                  |
| `size_id`        | `Size_id` | Dimension/length tier; used for price lookup when no product-specific price exists |
| `thickness`      | number    | In cm; used in M3 volume formula                                                   |
| `width`          | number    | In cm; used in M3 volume formula. `null` for products sold by volume (no fixed width) |
| `length`         | number    | In cm; used in M3 volume formula                                                   |
| `m2_brut`        | number    | Gross m² per piece; used for M2 price calculation                                  |
| `m2_util`        | number    | Net (usable) m² per piece; used for M2 NET-mode quantity conversion                |
| `piece_per_pack` | number    | Pieces per pack; used for M2 PAC-mode and pack breakdown display                   |

`m2_brut`, `m2_util`, and `piece_per_pack` are only relevant for products with `unit_id = M2`.

For M3 products without `width` (i.e. products sold by the piece rather than by volume), the price formula falls back to `unit_price × quantity`.

Products may exist without a currently configured price. The application must be able to identify products that require price configuration.

---

## 6.4 Category (quality grade)

In the domain, "category" means the **quality grade** of a product or of a specific line item in an offer/order. The four grades are: **A** (premium), **AB** (unsorted mix of A and B, as it arrives on the truck), **B** (board/secondary), **T** (terrace: always picked out of A; it is priced as T but has no stock of its own). See section 6.0 for enum values.

A single physical product may be sold at multiple quality grades. Each grade has its own price row in the `prices_new` table.

Pricing is configured at the category level via the `prices_new` table (matched by `category_id + unit_id + size_id`). Product-specific overrides are also possible (matched by `product_id + category_id + unit_id`). See section 10 for the full lookup hierarchy.

---

## 6.5 Stock

Stock represents the currently available inventory, **per stock grade**: the `stocks` table has one row per product and grade (`category_id` 1 = A, 2 = AB, 3 = B).

| Product                                   | Stock grades it has |
| ----------------------------------------- | ------------------- |
| up to 7 m long (`length <= 700` cm), not M2 | A, B and AB         |
| longer than 7 m                           | AB only (no A/B split exists above 7 m) |
| M2                                        | one AB row, not tracked by the booking triggers (as before) |

**Stock grade rule** — which grade an order item is booked and deducted from:

1. M2 product → not tracked;
2. longer than 7 m → AB, whatever grade it is sold at;
3. sold as T (terrace) → A;
4. otherwise the sold grade (A, AB or B).

The rule lives in SQL (`public.stock_category_for`) and is mirrored by `stockCategoryFor()` in `@shared/utils/stock.util`; keep both in step. Stock rows are created by the database (`products_stock_rows` triggers) when a product is added or its length/unit changes. If a product stops being graded (e.g. its length becomes more than 7 m), its A and B pieces are merged into AB; after any such change its bookings are recomputed for the new rule.

An order may book more than is available: available stock (`stock - booked_stock`) can go negative, which the UI shows as a warning, not an error. Goods arrive as AB (truck intake) and are moved to A/B by a sorting; see §12.

Future versions should support:

```text
current stock
+
ordered stock / incoming stock
=
future availability
```

Do not implement future stock semantics by pretending incoming stock is already available.

---

## 6.6 Offer and Order

Offers and orders are stored in the same `orders` database table and share the same data shape. They are distinguished by the `just_offer` boolean flag:

- `just_offer = true` → the record is an **offer** (a commercial proposal not yet confirmed).
- `just_offer = false` → the record is an **order** (accepted/active).

An offer is converted to an order by setting `just_offer = false`.

### Order / offer fields

| Field                  | Type              | Notes                                                                           |
| ---------------------- | ----------------- | ------------------------------------------------------------------------------- |
| `client_id`            | number            | FK → clients                                                                    |
| `operator_id`          | uuid              | FK → profiles (the employee who created it)                                     |
| `date_order_placed`    | timestamp         | Creation timestamp (UTC)                                                        |
| `expected_delivery`    | date              | Target delivery date                                                            |
| `until_delivery_date`  | boolean           | `true` = deliver any time before the expected date (flexible deadline)          |
| `for_first_hour`       | boolean           | `true` = deliver in the first hour of the delivery day (morning priority)       |
| `date_order_delivered` | date \| null      | Set when marked as delivered; `null` = not yet delivered                        |
| `total_amount`         | number            | Sum of all line-item prices before voucher                                      |
| `total_amount_final`   | number            | Total after voucher discount                                                    |
| `voucher`              | string            | Discount code; see section 10 for format                                        |
| `comment`              | string            | Free-form notes; delivery fee and TVA note are appended here automatically      |
| `total_quantity`       | number            | Total **M3 volume** across all line items (used for transport/tonnage overview) |
| `paid_amount`          | number            | Amount already paid by the customer; editable via a popup triggered by tapping the price cell in the order table |
| `delivery_fee`         | number            | Delivery cost in RON; appended to comment as `"Transport: N RON"`               |
| `delivery_address`     | string            | Delivery address for this order; defaults to `client.address` if not overridden |
| `sort_order`           | number            | Admin drag-and-drop priority position                                           |
| `just_offer`           | boolean           | `true` = offer, `false` = order                                                 |
| `deleted_at`           | timestamp \| null | Soft-delete timestamp; `null` = active                                          |

### Order item fields

Each line item in an order (table `order_items`) contains:

| Field          | Type    | Notes                                                                                                                                          |
| -------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `product_id`   | number  | FK → products                                                                                                                                  |
| `order_id`     | number  | FK → orders                                                                                                                                    |
| `quantity`     | number  | Quantity in the product's native unit (or m² for M2 products stored as BRUT m²). Always more than 0 (database check; the add buttons refuse 0)  |
| `category_id`  | number  | Quality grade chosen for this line item (FK → categories)                                                                                      |
| `price`        | number  | Total price for this line item (already calculated); 0 or more (database check)                                                                 |
| `item_status`  | boolean | `false` = pending; `true` = delivered/completed. Set to `true` for all items when the order is marked delivered. Can also be toggled per item. |
| `packs_pieces` | string  | For M2 products: pack breakdown in format `"Np + Mb"` (N full packs, M extra pieces). Empty for non-M2 products.                               |

An order can be marked as delivered, which sets `date_order_delivered` to today and sets all `item_status` flags to `true`.

---

## 6.8 Deleted entities

Deleted records may be soft-deleted where appropriate.

Deleted orders and offers should be recoverable from the Deleted page. Deleting an offer (from the offers table, or by ticking "delete the offer" for "Create order", §8.10) is a soft delete, the same as for orders.

A denied user is erased at once, profile and sign-in account (§5.2). An approved user is never erased by the app.

Do not assume that "delete" always means immediate physical deletion.

---

# 7. Navigation

The application currently contains these conceptual routes/pages:

```text
/auth
/wait-to-approve
/reset-password

/user

/offer
/offer/create
/offer/client
/offer/overview

/orders
/offers

/clients
/products
/settings
/deleted
```

The `/offer` page may eventually be renamed to a more general start/dashboard page.

Avoid hard-coding the assumption that `/offer` must always be called "offer" in UI text.

---

# 8. Page Specifications

## 8.1 Auth Page

### Purpose

Entry point for authentication.

### Features

- sign up;
- log in;
- reset password.

### Rules

- does not require application approval;
- unauthenticated users can access it;
- after successful sign-up, redirect to `/wait-to-approve`;
- an already authenticated and approved user should not unnecessarily remain on the authentication page.

---

# 8.2 Wait-to-Approve Page

### Purpose

Inform newly registered users that their account requires administrator approval.

### Rules

- does not require application approval;
- requires the user to be authenticated;
- user remains here until approved;
- once approved, the user can enter the protected application.

The page should clearly communicate that the account exists but is awaiting administrator approval.

Avoid forcing users to repeatedly sign up.

---

# 8.3 Reset Password Page

### Purpose

Allow a user to set a new password after following the password-reset email.

### Rules

- does not require application approval;
- should only be reachable through the valid reset-password flow;
- invalid/expired reset links must be handled gracefully: opened without a recovery link (no `?code=` / `#access_token=`), or with one Supabase refused, the page says so at once and offers "back to login"; a link that has not become a session within 10 seconds is treated the same;
- after successful reset, redirect to the appropriate authentication/application flow.

The reset email links back to the app it was requested from (`window.location.origin` + `/reset-password`): live, the staging channel or localhost. Each such URL must be in the Supabase project's Auth redirect allow list.

---

# 8.4 User Page

### Purpose

Personal profile and user administration.

### Normal user

A user can:

- view their own information;
- manage permitted profile information.

### Admin

An admin can additionally:

- see unapproved users;
- approve users;
- deny users;
- upgrade a user to admin;
- downgrade an admin to user.

### Important rule

The user profile must be approved before protected application access is granted.

---

# 8.5 Start / Offer Page

Current conceptual route:

```text
/offer
```

This may become the application's main start page in the future.

### Features

- start creating an offer;
- navigate to products/inventory;
- provide quick access to common depot workflows.

### Access

Approved users only.

### UX

This page should prioritize the actions users perform most frequently.

---

# 8.6 Offer Create Page

Route:

```text
/offer/create
```

### Purpose

Create the product list for an offer.

### Features

Users can:

- browse/select products;
- set product quantity;
- set product category (quality grade: A, AB, B, or T);
- view selected products;
- edit selected products;
- remove selected products;
- continue to customer selection.

The selected products behave similarly to a shopping cart.

### UX requirements

The cart should remain easy to edit.

Users should not lose entered quantities or product selections when navigating between offer creation steps.

---

# 8.7 Offer Client Page

Route:

```text
/offer/client
```

### Features

- select an existing customer;
- create a new customer;
- edit a selected customer;
- continue to offer overview.

The customer-selection workflow should minimize unnecessary navigation.

If a customer is created during offer creation, the newly created customer should become available immediately for the current offer.

---

# 8.8 Offer Overview Page

Route:

```text
/offer/overview
```

### Purpose

Final review and pricing before saving an offer/order.

### Features

- view selected customer;
- change customer;
- view selected products;
- update product list;
- choose special price for a product;
- choose special price for a category;
- review customer information;
- add/edit additional offer information;
- save the offer/order.

After saving:

```text
offer/order created
        ↓
redirect to offer/order details
```

### Important

Pricing decisions should use a single consistent pricing model.

Avoid implementing special-price calculations independently in:

- offer create;
- offer overview;
- order details;
- print view.

---

# 8.9 Orders Page

Route:

```text
/orders
```

### Purpose

Manage existing orders.

### Table filters

The order list should support categories such as:

- all;
- open;
- closed;
- for today.

### Sorting

Users can sort by:

- delivery date;
- creation date.

Admins additionally have an order-priority sorting mechanism using drag and drop.

The priority/order position must be persisted reliably. A drag while a search, status filter or date range hides some orders places the dragged order next to the row it was dropped on, keeps the hidden orders where they were, and renumbers the whole list (`moveOrderInFullList()`), so no order is left without a position.

A new order or offer gets the next position at the end of the admin sort (`MAX(sort_order) + 1`, trigger `orders_default_sort_order` → `assign_default_sort_order()`, `20261125120000_orders_default_sort_order.sql`); that migration also numbered the orders that had no position, after the numbered ones, by expected delivery.

### Search

Provide a single search input that can search by:

- customer name;
- customer address.

The UI should avoid forcing users to choose which field they are searching.

### Date filtering

Users can select a period and see the orders whose **expected delivery** falls in it; the field's label says so ("Perioadă (livrare așteptată)"). Fixing a start-after-end range clears the error on both fields.

Typed dates (here and in the overview's expected delivery) are read in the UI language's order: Romanian day first (`1.12.2026`, `01.12.26`), Hungarian year first (`2026.12.01.`). ISO `2026-12-01` is accepted in both languages. Text that is not a real day shows an error under the field and is not used; the overview's Save stays disabled until the date is valid and not in the past. Rule: `parseTypedDate()` in `@shared/utils/typed-date.util`, used by `AppDateAdapter` (`provideAppDateAdapter()` instead of `provideNativeDateAdapter()`).

### Row actions

Selecting an order should allow the user to:

- open details;
- view more information.

Admins may additionally:

- delete the order.

Deleting and restoring are enforced in the database, not only in the UI (§21).

### Order details

A user can:

- view all order details;
- close details and return to the table;
- call the customer by tapping the phone number;
- open the customer address in maps;
- edit the order description;
- add a product;
- edit a product;
- delete a product;
- change the prices of the saved items (see 10.3, "Changing prices of a saved offer or order");
- print order details;
- mark the order as delivered.

The items card ends with the amount to pay (`total_amount_final + delivery_fee`). When a voucher or a delivery fee is set, it shows the subtotal (`total_amount`), the voucher discount and the transport above it, so the lines add up to the total. When something has been paid (`paid_amount`), the paid amount and the remainder follow the total.

Adding, editing and deleting a product save at once and confirm with a toast; deleting asks first. Saving an order or offer, recording a payment, deleting, restoring and permanently deleting also confirm with a toast.

The offers table shows the expected delivery date in its "Expected delivery" column, like the orders table; the creation date is in the expanded row.

Editing a product keeps its current unit price when only the quantity changes (except M2 products), so a price set by hand is not lost. Changing the category re-prices the item from the price list.

### Delivery

"Delivered" should be represented as a meaningful domain state, not merely a visual flag.

Future delivery-status functionality should build on this model.

---

# 8.10 Offers Page

Route:

```text
/offers
```

### Purpose

Manage saved offers.

The offers page is similar to the orders page but intentionally simpler.

### List behavior

The table supports:

- search by customer name/address;
- date-period selection.

The current offers table does not need the same filtering/sorting system as orders.

### Offer details

Offer details should support behavior similar to order details.

Instead of "mark as delivered", the offer provides:

#### Create order command

Redirect to:

```text
/offer/overview
```

The existing offer data should populate the workflow: items at the offer's prices, the client, and in the overview the transport fee, the voucher, the delivery address, the comment (without the TVA and "Transport: N RON" lines, which are added again on save) and the expected delivery date (unless it is already past; then the usual today + 3 days). These are kept with the cart (`CartStore.sourceOffer`, localStorage), so a reload keeps them.

The carry-over belongs to the offer's client (`carryOverDecision()` in `cart/offer-carry-over.ts`). It applies only while that client is selected; once another client is chosen it is dropped: nothing is prefilled from the offer and the offer is not deleted. Line edits on `/offer/create` keep it, so the offer's lines can be adjusted before the order is saved. While it applies, the overview shows a banner "Din oferta #N" (or "Înlocuiește oferta #N (se șterge la salvare)" when "delete the offer" was ticked) with a button that unties the cart from the offer (the prefilled values stay editable, the offer is not deleted).

The user can decide whether the original offer should:

- remain;
- be deleted.

"Be deleted" happens only when the new order is saved, in the same transaction (`place_order(..., p_offer_to_delete)`): the offer is soft-deleted (Deleted page, restorable by an admin). If the user gives up before saving, the offer stays among the offers.

#### Transform into order

Convert the offer directly into an order using its current data.

The transformation should preserve:

- customer;
- products;
- quantities;
- categories (quality grades);
- prices;
- special prices;
- relevant description/data.

The operation should not accidentally alter the original offer unless the intended business rule explicitly requires it.

---

# 8.11 Clients Page

Route:

```text
/clients
```

### Features

- list/search customers;
- select customer;
- create customer;
- view customer information;
- edit customer information;
- view order history.

Selecting a customer should provide a clear transition between:

```text
customer information
customer order history
```

---

# 8.12 Products Page

Route:

```text
/products
```

### Features

- list products with their A / B / AB stock (total, available, m³), and a total;
- search products;
- filter: all · to sort (AB pieces of a product up to 7 m) · shortage (negative available);
- sort by total stock;
- correct stock per grade (absolute values, ≥ 0);
- start a sorting (AB → A / B / waste) for a product with AB stock.

The stock is reloaded every time the page is opened (there is no realtime subscription). It is also reloaded when the offer page opens and when the app comes back to the foreground (at most every 30 seconds), so the stock shown while building an offer is current.

### UX

The product list is an inventory tool, not merely a product catalogue.

Stock information must therefore be prominent.

The page should work well on a phone while still being suitable for a future desktop layout.

---

# 8.13 Settings Page

Route:

```text
/settings
```

### Features

Product management:

- add product;
- edit product;
- configure product special price;
- edit stock;
- add prices to products without prices.

Pricing management:

- edit category prices;
- edit special prices.

An m³ matrix price always has a grade and a size: the selected grade and size chips cannot be tapped off. Under the price the page lists the M3 products of that size the price applies to (those without their own price in that grade).

### Security

These are configuration operations and may require elevated permissions depending on the specific operation.

If an operation is admin-only, enforce this in Supabase authorization as well as the UI.

---

# 8.14 Deleted Page

Route:

```text
/deleted
```

### Features

- view deleted orders and offers (each labelled as order or offer);
- restore deleted orders and offers.

### Auto-purge

Soft-deleted **orders and offers** are automatically and permanently purged **10 days** after their `deleted_at` timestamp. The purge runs in the database every night at 02:30 UTC (pg_cron job `purge-deleted-orders` → `private.purge_deleted_orders()`), so it does not depend on anyone opening the Deleted page; the page itself never deletes anything on load. A countdown is shown in the Deleted page so employees know how long before an order is unrecoverable (0 days: it goes in the next nightly run). The constant `DAYS_UNTIL_PERMANENT_DELETE = 10` controls the countdown and must match the interval in the purge function.

### Deleted users

Users are not on this page. A denied user is erased at once (§5.2); `deny_user` refuses an approved user, so an active user cannot be deleted by accident.

---

# 9. Offer and Order Workflow

The canonical workflow is:

```text
Start
 ↓
Create offer
 ↓
Select products
 ↓
Set quantity + category (quality grade)
 ↓
Select/create customer
 ↓
Review
 ↓
Apply pricing
 ↓
Save offer
 ↓
Offer details
 ↓
 ┌───────────────────────┐
 │                       │
 ↓                       ↓
Keep as offer       Transform to order
                         ↓
                       Order
                         ↓
                    Delivery
```

An offer may also be used as the starting point for creating an order while allowing the user to make changes.

### Cart persistence

The product selection (cart) is persisted to `localStorage` throughout the offer creation workflow. If the user returns to the offer creation flow after more than **10 minutes** of inactivity, they are prompted to either restore the saved cart or discard it and start fresh. The prompt only appears when one of the offer creation pages is opened; until then the saved cart is left as it is, and it is replaced if the cart is filled from elsewhere (e.g. an offer loaded into the cart). A saved cart with no products is dropped without asking.

The cart and the client chosen for the offer belong to the user who built them (the saved cart records its owner). When another user signs in on the same device, the cart is emptied, the saved cart removed and the chosen client cleared; a saved cart of another user is never restored. The same user keeps them across a page reload, a sign-out or an expired session.

### Cart totals

Below the cart: the total, and "Total B" / "Total A", what the cart would cost with every line in that grade (the arrow switches the lines to it). A line whose product has no price in that grade keeps its own price; the pill then says how many such lines there are. Adding the same product and grade again asks to add to the line or replace it; either way the totals update at once. Adding sums quantity and price; for M2 lines the packs and loose pieces are worked out again from the summed quantity (pieces = quantity / m2_brut), so loose pieces that fill a pack become a pack (5 + 5 pieces with 10 per pack = 1 pack). An M2 line of an offer loaded into the cart gets its breakdown the same way, so the order made from it saves it again. Switching a line to a grade another line of the same product already has merges the two the same way. A line with quantity 0 is not added.

When two lines merge and one of them had a hand-set price (e.g. from an offer loaded into the cart), the merged line keeps counting as hand-set, so it is not re-priced from the list later: losing a negotiated price is worse than missing an automatic update. Changing a line's grade, or the "Total A / B" arrows, re-price it from the list and make it list-priced again.

A line's price is the same from the moment it is added as later in the cart and the overview: the list price with the B board discount, then the TVA discount when the selected client has `tva = true` (section 10.3). The grade button steps A → AB → B → T → A and skips grades without a price; when no grade has a price, the line keeps its grade.

---

# 10. Pricing Rules

Pricing is a core business domain and must be treated carefully. All price calculations must go through the shared `ProductUtil` service (`@shared/utils/product.util`). Do not re-implement the same formula in component templates or page components.

---

## 10.1 Price lookup hierarchy

Prices are stored in the `prices_new` table. Each row has `unit_id`, `category_id`, `size_id`, and optionally `product_id`.

**Lookup order (applied per line item):**

1. Check whether any row in `prices_new` has a non-null `product_id` matching this product.
2. **If yes** → use the row that matches `product_id + category_id + unit_id` (product-specific price).
3. **If no** → use the row that matches `size_id + category_id + unit_id` (category/size matrix price).

If no matching price row exists the product is considered unpriceable and must be flagged to the admin. On `/offer/create` such a product can be picked, but adding it to the cart is refused with a message that an admin must set its price (`SNACKBAR.PRODUCT.NO_PRICE`); it never takes over the price of the previously picked product.

**Database rules** (`20261126090000_prices_constraints.sql`): at most one row per product and grade, and one general row per unit, size and grade (a second one is refused as a duplicate); a general row must have a size; a product's own row must have the product's unit when it is written. A later unit change of the product leaves its old rows, which the lookup ignores.

A product that has its own rows never falls back to the matrix, not even for a grade it has no own row in. Only own rows of the product's unit count: rows left from a unit change are ignored and the matrix applies. The rule lives in one place: `priceRowsForProduct()` (all rows of a product) and `findBasePrice()` (its row in one grade) in `@shared/utils/product.util`; every lookup (product card, cart, order details, price panels) goes through them.

---

## 10.2 Price calculation formulas

The formula used depends on the product's `unit_id`.

### BUC and BUNDLE

```
total = quantity × unit_price
```

### M3

```
total = (width × length × thickness / 1,000,000) × unit_price × quantity
```

> Units: `width`, `length`, `thickness` are in **cm**. Dividing by 1,000,000 converts cm³ → m³.

If the product has no `width` (e.g. sold by the piece rather than by volume):

```
total = unit_price × quantity
```

### M2

M2 products require the user to choose a **quantity input mode**:

| Mode   | Input meaning           | `totalPieces` formula        |
| ------ | ----------------------- | ---------------------------- |
| `BRUT` | desired m² (gross)      | `ceil(qty / m2_brut)`        |
| `NET`  | desired m² (net/usable) | `ceil(qty / m2_util)`        |
| `BUC`  | individual pieces       | `ceil(qty)`                  |
| `PAC`  | number of packs         | `ceil(qty × piece_per_pack)` |

Once `totalPieces` is known:

```
total = totalPieces × m2_brut × unit_price
```

The **pack breakdown** (`packs_pieces`) is also derived from `totalPieces`:

```
packsNeeded     = floor(totalPieces / piece_per_pack)
extraPieces     = totalPieces mod piece_per_pack
packs_pieces    = "Np + Mb"   (e.g. "3p + 2b" = 3 full packs + 2 extra pieces)
```

When recalculating a saved cart item, `BRUT` mode is used as the default.

---

## 10.3 Price adjustments

Adjustments are applied **on top of the looked-up unit price** before the formula in 10.2 is run.

### Category B board discount

Applies when **all three** conditions are true:

- `unit_id = M3`
- `category_id = B`
- `product.thickness = 2.5`

```
unit_price -= 50   // RON per m³
```

This is the only hardcoded thickness-based pricing rule.

### TVA reverse-charge discount

Applies when `client.tva = true` (PJ customers with reverse-charge VAT):

| Unit   | Adjustment                   |
| ------ | ---------------------------- |
| M3     | `unit_price -= 100` RON/m³   |
| BUNDLE | `unit_price -= 5` RON/bundle |
| BUC    | no adjustment                |
| M2     | no adjustment                |

### Manual per-row discount (offer overview)

In the offer overview page, an employee can manually set a different unit price for any price row. The difference is stored as a `discount` value and applied when recalculating cart item prices.

A price typed for a **general row** keeps the Category B board discount: a 2.5 cm B board in that row costs `typed − 50`, every other item exactly the typed price. A price typed for a **product row** is taken as is (that row's base already includes the −50). The order-details price dialog follows the same rule, so an offer priced in the overview opens there as one row with one final price.

**Order of adjustments:** Category B board discount → TVA discount → manual discount.

**Single source in code:** the first two steps (list price → charged unit price) are `effectiveUnitPrice()` in `src/app/shared/utils/product.util.ts`, and the amounts are the named constants next to it (`B_BOARD_DISCOUNT`, `B_DISCOUNT_THICKNESS`, `TVA_M3_DISCOUNT`, `TVA_BUNDLE_DISCOUNT`). Every screen that prices an item from its list price calls that function. Do not write these rules out again at a call site.

### Changing prices of a saved offer or order

Offers and orders can be re-priced in place from the details screen (price icon in the top bar), without creating a new record. The dialog shows the same price panel as the offer overview:

- One row per unit / category / size used in the order, or per product when the product has its own list price or "different price for everything" is on. A product row wins over the general row for that product.
- Base price: the list price, as in the overview panel (below). The adjustment is how far the items are from their own list price; the item's unit price is worked back from the saved line total (per m³ for M3 boards with a width, otherwise per unit of quantity). A 2.5 cm B board charged its 50 less is therefore not an adjustment. When the items of a row carry different adjustments, the row shows "different prices" and no final price until a new one is typed.
- Typing a final price sets the row's adjustment (`final − base`). Each item of the row is re-priced at its own list price (B board discount → TVA) plus that adjustment, with the formula in 10.2; an item without a list price gets the final price. Typed prices are kept when "different price for everything" is switched. Nothing is saved until Save; the changed items and the new order totals (10.4, voucher applied) are saved in one transaction (`update_order_item_prices`).
- M2 items are not listed: their price depends on the pack breakdown. Their price is changed through the product edit (custom price).

### Base price shown in the offer overview panel

The overview panel lists the price rows in use, each with a base price (`calculateActualPrice`). This is a display value; what an item is charged is always computed per item as described above.

- A **general row** (not tied to one product) shows its list price, minus the TVA discount where it applies. It does **not** show the −50 board discount, even if a 2.5 cm board in the cart is priced from it — that board still gets its −50 per item.
- A **product-specific row** shows the −50 when that product is a 2.5 cm board and is in the cart at category B.

---

## 10.4 Total price and voucher

```
totalPrice (before voucher) = sum of all line-item totals
```

A voucher can be applied in the offer overview:

- **Percentage discount:** voucher string contains `%` (e.g. `"15%"`) →
  `finalTotal = totalPrice × (1 − 0.15)`
- **Absolute discount:** voucher string is a number (e.g. `"200"`) →
  `finalTotal = totalPrice − 200`
- A leading `-` character is stripped before parsing.
- When the voucher or the items of a saved order are changed in order details, the final total is never below 0 and is rounded to 2 decimals (`applyVoucher` in `@features/orders/store/order-details/order-details.computed`).

The `total_amount` field on the order stores the pre-voucher total; `total_amount_final` stores the post-voucher total.

---

## 10.5 Total quantity (`total_quantity`)

`total_quantity` is the **total M3 volume** across all line items. It is used for transport and tonnage display, not for pricing.

```
volumeM3 per item = (width × thickness × length / 1,000,000) × quantity
                    [× 10 for BUNDLE items, since a bundle = 10 pieces]
```

> Units: `width`, `thickness`, `length` are in **cm**. Dividing by 1,000,000 converts cm³ → m³.

Each line's volume comes from `lineVolumeM3()` in `@shared/utils/product.util` (not rounded, so many small lines are not rounded away); a product without a width is sold by volume, so its quantity is already m³. The total is rounded once, to 3 decimals (`roundM3()`). The cart (`calculateTotalQuantity`), the saved order (`orderTotals`) and the PDF use this one rule, so an offer turned into an order keeps its m³ exactly.

M2 and BUC items are excluded from this total (`countsInVolumeTotal()`; `countedVolumeM3()` per order line). The printed PDF uses the same rule per line: an M2 or BUC line shows "–" in the m³ column, so the lines add up to the total, and when the total is 0 the m³ column is left out altogether.

---

## 10.6 Centralisation rule

Do not calculate prices independently in multiple components.

If the pricing hierarchy or a formula changes:

1. Update `ProductUtil` and the pure functions in `@shared/utils/product.util`: `priceRowsForProduct` / `findBasePrice` (lookup), `effectiveUnitPrice` (B and TVA adjustments), `rowAdjustment` (manual overview adjustment), `lineVolumeM3` / `pieceVolumeM3` (volume), `m2BrutQuantity` / `m2FromM3` / `packsPiecesLabel` (M2).
2. Components and templates only call these; they hold no formula of their own.
3. Update `calculateActualPrice` in `@shared/utils/product.util` (used by `offer-overview-page.component.ts`) if the adjustment logic changes.
4. Update any relevant tests.
5. Update this section of SPEC.md.

---

# 11. Customer Pricing

Customers are either PF (individual) or PJ (legal entity). See section 6.2 for client fields.

## Reverse-charge VAT (TVA) pricing

When a PJ customer has `tva = true`, they operate under reverse-charge VAT. This triggers automatic price reductions for M3 and BUNDLE products (see section 10.3 for exact amounts) and adds the note `"Taxare inversa - fără TVA"` to the order comment.

The mechanism is the `tva` boolean on the client record — there is no separate pricing table for TVA customers. The UI should make the TVA status clearly visible when selecting a customer.

## Price reproducibility

Pricing must be reproducible: the saved order/offer must retain the actual commercial price used at the time of saving (stored as `price` on each `order_item`).

Do not rely on recalculating prices from today's product configuration when displaying historical orders — the `prices_new` table may have changed since the order was created.

The `total_amount` and `total_amount_final` fields on the order record also persist the total at save time.

---

# 12. Testing

## 12.1 Unit tests (Vitest)

Pure business-logic functions — price formulas, discount adjustments, quantity calculations — must have Vitest unit tests.

- **File naming**: `<module>.vitest.spec.ts` alongside the source file.
- **Run**: `npm run test:unit` (single pass) or `npm run test:unit:watch` (watch mode). The single pass type-checks the spec files first (`tsconfig.vitest.json`); Vitest alone does not, so a spec calling a function with the wrong arguments would otherwise run and fail for the wrong reason.
- **Config**: `vitest.config.mjs` at the project root. Path aliases (`@core`, `@shared`, `@features`) are resolved automatically.
- **Scope**: Test exported pure functions. Do not use Angular `TestBed` or DI in Vitest tests — use plain `new ClassName()` for classes without constructor dependencies.

Current test file: `src/app/shared/utils/product.util.vitest.spec.ts` covers `calculatePrice`, `applyBDiscount`, `applyTvaDiscount`, `effectiveUnitPrice`, and adjustment ordering.

## 12.2 Component tests (Angular unit-test builder + Vitest)

Angular component behaviour (routing, template rendering, DI interactions, guards) is covered by `*.spec.ts` files run by the Angular `unit-test` builder with Vitest in jsdom. `src/test.ts` is its setup file and provides the app-wide test providers.

- **Run**: `npm test` (watch) or `npx ng test --watch=false` (single pass, as in CI)
- **Deploy gate**: both GitHub workflows run `npm run test:unit` and the component specs before building; a failing test stops the deploy.

## 12.3 Rule

Every bug fix or new feature that touches pricing, cart state, or core business logic must include or update a matching Vitest test. This is not optional — the goal is to make regressions visible before they reach production.

# 12. Inventory and Stock

Current functionality:

- view stock per grade (A / B / AB, see §6.5);
- correct stock per grade;
- use stock information while creating orders (the grade the item will be taken from is shown);
- register truck deliveries and add them to AB stock when validated;
- sort AB pieces into A, B and waste.

SQL: `supabase/migrations/*_graded_stock.sql` (undo: `supabase/rollbacks/graded_stock_rollback.sql`).

### `booked_stock`

The `stocks` table (and the TypeScript `Stock` type) contains a `booked_stock` column, per grade.

**Maintained by three Postgres triggers on `order_items`** (real orders only, `just_offer = false`; M2 products are ignored). Every change goes to the grade given by the stock grade rule (§6.5: T → A, longer than 7 m → AB).

An item's effect on its grade: not delivered → `booked_stock += quantity`; delivered → `stock -= quantity`.

| Trigger function               | Fires on | Effect                                                                                           |
| ------------------------------ | -------- | ------------------------------------------------------------------------------------------------ |
| `trg_order_item_book_stock`    | INSERT   | applies the item's effect (`booked_stock += quantity`)                                           |
| `trg_order_item_status_change` | UPDATE   | removes the old effect and applies the new one, so a change of delivery status, quantity, category or product moves the booking to the right grade |
| `trg_order_item_delete_unbook` | DELETE   | if the item was not delivered: `booked_stock -= quantity` (a delivered item stays deducted)       |

This also applies to a delivered item (decided 2026-11-23): changing its category or quantity is treated as a correction, so the deduction moves with it. Example: 10 pieces delivered as T took 10 from A; changing the line to AB gives A its 10 pieces back and takes 10 from AB instead.

When graded stock was introduced, `booked_stock` was recomputed from the undelivered items of real orders. This intentionally changed visible booked numbers wherever an offer had been converted into an order without booking (staging: 47 → 79 in total).

**Offer ↔ order conversion** (trigger `orders_offer_conversion_stock` on `orders.just_offer`): offer items have no stock effect. When an offer becomes an order (any approved user, "direct transform"), every item's effect is applied: undelivered items are booked, items already marked delivered are deducted. When an admin turns an order back into an offer (only admins may, `prevent_order_to_offer`), every item's effect is removed again. Before this trigger existed (until 2026-11-23), converted offers were never booked, and delivering their items pushed `booked_stock` below zero; `booked_stock` was recomputed once to repair that.

**Deleted orders** (trigger `orders_deleted_stock` on `orders.deleted_at`, decided 2026-11-24): a soft-deleted order books nothing. Deleting it releases the bookings of its undelivered items; restoring it books them again. Delivered items stay deducted either way, as for a permanent delete (the goods have left). While an order is deleted its items have no stock effect at all (`order_is_real` is false), so the nightly purge does not release them a second time. Until 2026-11-24 a deleted order kept its bookings until it was purged; `booked_stock` was recomputed once without deleted orders.

### Truck intake (`shipments`, `shipment_items`)

When a truck arrives, nobody knows yet how much of it is A and how much B, but the goods must be in stock immediately. So a truck delivery always enters stock as **AB**.

1. **Draft** (`/shipments/new`): date of arrival, truck / supplier name, comment, and lines (product + pieces; M2 products are not allowed). The page shows the total m³ (M3 and bundle products only, as on the products page) so it can be checked against the delivery papers. A draft can be edited and deleted (`save_shipment`, `delete_shipment`).
   - A line's quantity can also be typed in **m³** (pcs / m³ switch in the field) for M3 and bundle products counted in pieces whose dimensions are known. The m³ is converted to the nearest whole number of pieces (bundles: one bundle = 10 boards' volume), and the field shows the pieces and the m³ they really are, e.g. 4 m³ of 7.5×15×400 → 89 pcs = 4.005 m³. Only the pieces are saved; m³ that rounds to 0 pieces is refused. Rule: `piecesFromM3()` / `m3InputAllowed()` in `@shared/utils/stock.util`.
   - The page says what still stops a save (name, date, a line, a valid quantity).
   - After a save the lines stay in the order they were typed, although the database returns them by product (`inScreenOrder()` in `shipment.util`), so "line 1" is still the same board when the papers are checked again.
   - Leaving a draft with unsaved changes asks first. An unsaved **new** truck is also kept on the device (localStorage) and offered back after a reload, e.g. the forced reload after a deploy.
   - **Two people editing one draft:** each save sends the draft's version (`shipments.updated_at`). If someone else saved it meanwhile, the save is refused (`SA007`) instead of the last writer silently winning. The page asks: load the other version (the user's unsaved edits are dropped), or keep their own edits, in which case the next save replaces the other version. A reload never replaces unsaved edits on its own.
2. **Validate** (`validate_shipment`): the draft becomes `validated` and every line's pieces are added to the product's AB stock, in one transaction. A shipment can be validated only once and is read-only afterwards. It is refused (`SA002`) if a line's product has become M2 since the draft was saved.

A bale may never be opened and be sold as AB; nothing else is needed for that.

The trucks list has Draft / Validated tabs, a search by truck name and, for validated trucks, a "to sort" filter (pieces left). It loads 50 trucks at a time, newest first. A validated truck shows who registered and who validated it, and each sorting shows who recorded it.

**Writes only through the database functions.** Approved users can read `shipments`, `shipment_items` and `stock_sortings` but not write them directly: every write goes through `save_shipment`, `validate_shipment`, `delete_shipment`, `record_sorting` or `delete_sorting`. These run with the database owner's rights, check `private.is_approved()` themselves, and set `created_by` / `validated_by` to the caller. Without this, a direct API call could reopen a validated truck and validate it again (AB added twice), or delete a sorting without moving its stock back.

### Sorting (`stock_sortings`)

At the sorting ramp the AB pieces are sorted, e.g. `7.5x15x400: 49 pcs AB → 40 A + 8 B + 1 waste`.

- `record_sorting`: AB `-=` A + B + waste, A `+=` A, B `+=` B, and the sorting is kept as a row (optionally linked to the validated truck it came from). Refused when the product has no A/B stock (M2 or longer than 7 m) or when AB stock is smaller than the pieces sorted. A sorting linked to a truck is also refused when it takes more pieces than are left of that product on the truck (received minus already sorted from it), or when the product is not on the truck.
- `delete_sorting`: undoes a sorting (typo fix): the pieces go back into AB. Refused when the sorted A or B pieces are no longer in stock.
- A sorting can be started from a validated truck, which shows per line: received / sorted / remaining. The dialog then shows and counts down what is left on that truck, not the whole AB stock. The Sort button is disabled until the truck's sortings have loaded, and once a line is fully sorted.
- It can also be started from the products page. There it counts against the product's whole AB stock (e.g. stock that existed before graded stock). The user may pick the validated truck the pieces came from, from those that still have pieces of this product left (`shipments_with_remaining`). The sorting then counts against that truck, as if started from it, so the truck reaches 100%.
- **Booked AB pieces:** a sorting is limited by the physical AB stock, not by AB free (stock − booked). If it takes AB pieces that customers ordered as AB, it is still allowed, but the dialog warns how many ordered pieces it takes and that AB free will be negative.
- The dialog cannot be closed while a sorting is being saved. The truck page reloads its sortings whenever the dialog closes.

Error codes raised by these functions (shown by the central toast, `apiErrorKey`):
- `SA001` not enough AB stock;
- `SA002` product has no A/B stock (or became M2, for a validation);
- `SA003` shipment already validated (or not validated, for a sorting);
- `SA004` a sorting cannot be undone because its A/B pieces are no longer in stock;
- `SA005` more pieces than are left of the product on the truck;
- `SA006` stock changed meanwhile (hand edit, below);
- `SA007` truck draft changed meanwhile;
- `SA008` a fraction of a piece in a hand stock edit (below).

`42501` is raised when the caller is not an approved user.

### Hand stock edit (`set_stock`, `stock_adjustments`)

Any approved user can correct a grade's stock by hand (products page pencil, admin "update stock"). The value is absolute (≥ 0) and is saved through `set_stock(stock_id, expected, new)`:
- `expected` is the value the user started editing from. If the stored value is different by now (a sale, a delivery, a sorting or another user's edit happened meanwhile), the save is refused with `SA006`. The page then reloads the stock and keeps the edit open with the new values, instead of silently overwriting that change.
- Every saved edit is logged in `stock_adjustments` (old and new value, who, when). The table is read-only through the API.
- Saving several grades shows one message.
- Products counted in pieces take whole numbers only: BUC, bundles, and M3 products with a width (`SA008` otherwise). M3 products without a width are sold by volume, so their stock is in m³ and may have decimals; M2 stock is in m². Rule: `countsWholePieces()` in `@shared/utils/stock.util`, mirrored in `set_stock`.
- A value the page cannot save (negative, not a number, a fraction of a piece) keeps the edit open with a message under the fields; nothing is sent.
- For the same products as on a truck line (M3 / bundle counted in pieces, dimensions known) the edit fields can be switched to **m³**. The typed m³ is converted to the nearest whole pieces (shown under the field) and saved as pieces; switching the unit drops what was typed. A positive m³ that rounds to 0 pieces is refused (it would wipe the grade's stock); typing 0 sets it to 0. In both places a decimal comma is accepted (`parseM3`).

**Unit change to M2.** When a product becomes M2, its A/B stock is merged into AB as for any product that stops being graded, and its bookings are set to 0. M2 is not tracked, so those bookings could never be released.

### Stock concepts

```text
stock (per grade)    ← stocks.stock: A, B, AB
reserved stock       ← booked_stock per grade, maintained by order_items triggers
available            ← stock - booked_stock (may be negative: more ordered than held)
incoming             ← truck deliveries; enter AB stock when validated
```

Future functionality:

- closing the offer → order booking gap listed above;
- stock per warehouse;
- warehouse-specific inventory.

Do not implement future inventory concepts prematurely unless the feature is explicitly requested.

---

# 13. Multi-Warehouse Support

A second warehouse is planned.

At application entry, the user should eventually be able to select the warehouse where they are currently working.

Future architecture should support:

```text
User
 ↓
Current warehouse
 ↓
Products / stock / orders
```

The warehouse should not be hard-coded into individual components.

When multi-warehouse support is introduced, warehouse context should be represented centrally and propagated to relevant queries/state.

Avoid creating a design where every component must independently determine the current warehouse.

---

# 14. Internationalization

The application supports:

- Hungarian (`hu`);
- Romanian (`ro`).

Users can switch language at any time through a language toggle.

Current implementation uses:

- `TranslateService`;
- translation files;
- translate pipe in templates.

## Rules

Every user-visible string must be translatable.

Do not introduce hard-coded user-facing text into components/templates unless there is a documented reason.

When adding a feature:

1. add Romanian translations;
2. add Hungarian translations;
3. use translation keys in the UI;
4. verify labels, errors, dialogs, empty states, buttons, and accessibility labels.

Translation keys should be descriptive and consistent.

**Dates and money** follow the language, using each country's convention: Romanian `24.11.2026` (short `24.11`), Hungarian `2026.11.24` (short `11.24`), with `HH:mm` added where a time is shown. Templates use the `appDate` pipe (`@shared/pipes/app-date.pipe`, formats in `display-format.util`), never a hard-coded `date:` format; date pickers follow the language through `syncDatePickerLocale()`. Money uses the `money` pipe: whole amounts without decimals (`960`), amounts with cents with two (`2.155,50`).

Avoid keys such as:

```text
text1
button2
label3
```

Prefer domain-oriented keys such as:

```text
orders.details.markDelivered
orders.empty
customers.create
products.stock
```

---

# 15. PWA Requirements

The application is a Progressive Web App.

Mobile use is the primary target.

Important requirements:

- responsive layout;
- touch-friendly controls;
- fast navigation;
- usable forms on small screens;
- no unnecessary horizontal scrolling;
- appropriate loading states;
- appropriate offline/service-worker behavior;
- installable PWA behavior.

When changing caching or service-worker behavior, verify that updated:

- translations;
- application code;
- configuration;
- assets

become available correctly.

Do not introduce caching that can cause users to operate on stale business-critical data.

---

# 16. Mobile-First Design

Mobile is the primary interface.

### Requirements

Buttons and controls should be easy to tap.

Forms should:

- use appropriate input types;
- avoid unnecessary fields;
- preserve entered values;
- minimize typing;
- support fast repeated data entry.

Lists should be designed for narrow screens.

Complex tables may need:

- responsive cards;
- horizontal scrolling where appropriate;
- condensed columns;
- details views.

Do not simply shrink a desktop table until it becomes unusable.

---

# 17. Desktop Design

Desktop support is planned.

The current application should remain mobile-first, but new UI should avoid decisions that make desktop support unnecessarily difficult.

Future desktop layouts should take advantage of:

- wider tables;
- side-by-side panels;
- persistent navigation;
- larger overview dashboards.

Desktop implementation should preferably reuse the same feature components and business logic.

---

# 18. Accessibility

The application should aim for modern accessibility standards, with **WCAG 2.2 AA** as the target.

Pay particular attention to:

- keyboard accessibility;
- focus management;
- form labels;
- color contrast;
- semantic buttons/links;
- accessible dialogs;
- error messages;
- screen-reader labels;
- touch target size.

Do not rely solely on color to communicate status.

---

# 19. Loading, Error, and Empty States

Every data-driven page should consider:

### Loading

Show a clear loading state without causing layout instability.

### Error

Show a useful translated error message.

Do not expose raw database/Supabase errors to normal users.

### Empty

Explain what the empty state means and, where appropriate, provide an action.

Examples:

```text
No orders found.
No customers found.
No products found.
No deleted orders.
No users awaiting approval.
```

---

# 20. Data Integrity

The application deals with real commercial data.

Never silently discard:

- customer information;
- selected products;
- quantities;
- prices;
- offer/order descriptions.

When a user navigates through a multi-step workflow, state must remain consistent.

When saving an offer/order:

- validate required data;
- prevent invalid quantities;
- validate product/customer references;
- preserve the actual price used;
- handle failures without falsely displaying success.

---

# 21. Delete and Restore Behavior

Deletion must be intentional.

For destructive actions:

- use confirmation where appropriate;
- explain what will happen;
- prevent accidental taps;
- update the UI after successful deletion;
- handle failed deletion.

Deleted orders should be restorable.

A restore operation must not create duplicate records.

**Who may delete and restore** (trigger `orders_guard_deletion` on `orders.deleted_at`, so a direct API call cannot skip it):

| Record | Soft delete           | Restore     | Permanent delete              |
| ------ | --------------------- | ----------- | ----------------------------- |
| Order  | admin                 | admin       | admin (RLS)                   |
| Offer  | any approved user (e.g. "delete the offer" with "Create order", done by `place_order` when the order is saved) | admin | any approved user (RLS) |

The UI shows the Delete button for an offer only to its author and to admins; the Deleted page is admin-only. A soft-deleted order releases its stock bookings (§12).

---

# 22. Printing

Offers/orders should have a print-friendly representation.

The printed document should prioritize:

- customer information;
- order/offer information;
- product list;
- quantities;
- categories (quality grades);
- prices where applicable;
- totals where applicable;
- relevant dates;
- additional description.

Printing should not depend on the visual mobile UI layout.

Prefer a dedicated print layout/CSS or dedicated print representation.

The PDF is built from that layout as images (html2canvas → jsPDF). The images are JPEG, so a one-page order stays around 250–300 kB (PNG made it 6.5 MB). The document title is "Comanda #37" / "Oferta #37", which the print dialog offers as the file name; a direct download is named "Comanda-37.pdf".

---

# 23. External Actions

The application should support common phone actions.

### Phone

Clicking a customer phone number should use an appropriate `tel:` link.

### Maps

Clicking a customer address should open a suitable maps application/service.

These actions should be progressively enhanced: the application should remain usable even if the device does not support the external action.

---

# 24. Security Requirements

Security is a first-class requirement.

### Never trust

Do not trust:

- hidden buttons;
- disabled buttons;
- route guards;
- frontend role values;
- client-side approval checks.

### Supabase

RLS policies must enforce access to protected data.

Admin-only database operations must be protected server-side/database-side.

Users must not be able to manipulate another user's data merely by modifying frontend requests.

### Policy model

The SQL lives in `supabase/migrations/` (`*_rls_require_approved_user.sql`, `*_rls_admin_only_writes.sql`; the emergency undo is `supabase/rollbacks/rls_rollback.sql`, kept out of `migrations/` so it is never applied by accident). Two helper functions in the non-exposed `private` schema answer "who is calling": `private.is_approved()` and `private.is_admin()` (approved **and** listed in `admin_users`).

| Who                    | Can do                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| Not signed in          | Nothing: no table access, no function calls                                                                     |
| Signed in, unapproved  | Read their own profile only                                                                                     |
| Approved user          | Read everything; create and edit clients, orders, offers, order items, stock; register, validate and delete truck deliveries; record and undo sortings; soft- and hard-delete offers |
| Admin                  | Additionally: edit prices and products, soft-delete, restore and hard-delete orders, restore offers, approve / deny users, change roles |

`admin_users` can be changed only by an admin. `stocks` is readable by every approved user but written only by database functions (`security definer`): the `order_items` booking triggers through `private.adjust_stock`, truck validation and sorting, and hand edits through `set_stock` (conflict check and audit log). The API role has no insert, update or delete right on it. Soft-deleting (`deleted_at`) is checked by the trigger `orders_guard_deletion`: only admins may delete or restore an order and restore an offer; any approved user may delete an offer (§21).

The app loads products, prices, stock and clients only once a user is signed in and approved, and reloads them after every sign-in.

### Sensitive operations

Pay particular attention to:

- user approval;
- role changes;
- deletion;
- restoration;
- pricing changes;
- stock changes.

---

# 25. State Management

I prefer signal store because it is centralized, modern and signal based and already used in the project, but use the simplest state mechanism appropriate to the feature.

### Local component state

Use Signals/local state for:

- UI state;
- toggles;
- local form state;
- temporary selections.

### Shared feature state

Use SignalStore or the established project pattern for:

- multi-step offer creation;
- cart/product selection;
- order list state;
- shared application data.

Do not introduce a store merely because one could be used.

Do not put temporary UI state into global state without a reason.

---

# 26. Forms

Forms are central to TomProdCom.

Forms should:

- be strongly typed;
- validate required fields;
- show useful translated validation messages;
- preserve user input when possible;
- prevent invalid submissions;
- provide clear save/cancel actions.

Avoid excessive validation that makes fast depot workflows frustrating.

---

# 27. AI Agent Development Rules

This section is especially important.

## 27.1 Before changing code

Before implementing a feature, an AI agent should:

0. **Invoke the matching skill/plugin first:**
   - Use the `supabase` skill and Supabase MCP plugin before touching any database or auth code.
   - Use the `angular-developer` skill before writing Angular code (components, services, stores, routing).
   - Use `context7` to fetch current library docs before using any third-party API (Angular, Supabase, NgRx, Material, RxJS, etc.).
   - Use `supabase-postgres-best-practices` before writing or changing any Postgres schema, RLS, or functions.
1. Read this `SPEC.md`.
2. Identify the relevant domain/page.
3. Inspect the existing implementation.
4. Search for existing components/services/stores that solve similar problems.
5. Inspect relevant Supabase queries/RPCs/types.
6. Inspect existing tests.
7. Inspect translation files for relevant terminology.
8. Understand routing and authorization requirements.
9. Make the smallest coherent change that solves the requested problem.

Do not immediately start editing the first component whose name matches the task.

---

## 27.11 Keeping documentation in sync

When business logic changes (pricing, auth, stock, workflow, domain model, customer rules), update `SPEC.md` to reflect the new intended behavior before or immediately after implementing the change.

When architecture conventions change (new patterns, new layers, new conventions), update `CLAUDE.md`.

Do not leave the specification describing the old behavior after a deliberate change.

If uncertain whether a change is intentional or accidental, preserve the old behavior and ask.

---

## 27.2 Do not invent architecture unnecessarily

Before creating:

- a new service;
- a new store;
- a new utility;
- a new component;
- a new database function;
- a new abstraction;

search the existing codebase.

Reuse existing architecture where appropriate.

If existing architecture is clearly problematic, explain the issue and propose a refactor rather than silently creating a second architecture.

---

## 27.3 Avoid scope creep

If asked:

> "Improve the desktop view of the orders page"

do not automatically:

- rewrite the order architecture;
- upgrade Angular;
- replace state management;
- redesign the database;
- rewrite all components.

Implement the requested change while preserving existing behavior.

If a larger change is genuinely required, identify it separately.

---

## 27.4 Preserve business behavior

A refactor must not unintentionally change:

- pricing;
- authorization;
- approval;
- stock;
- order states;
- offer/order transformation;
- customer classification;
- deletion behavior.

If behavior changes intentionally, tests and this specification should be updated.

---

## 27.5 Database changes

Before changing Supabase schema:

1. inspect the existing schema;
2. identify dependencies;
3. inspect RLS policies;
4. inspect functions/RPCs;
5. inspect frontend types/queries;
6. consider existing data;
7. provide a migration when appropriate.

Never assume the database is disposable.

---

## 27.6 RLS

Any new table or protected operation should have an explicit authorization strategy.

Do not add a table and leave it publicly writable because the UI only exposes the operation to admins.

---

## 27.7 Translations

Every new user-facing string requires both:

- Hungarian;
- Romanian.

Do not leave English development text in production UI.

---

## 27.8 Tests

When modifying business logic:

- update existing tests;
- add tests for new behavior;
- test important edge cases.

High-priority test areas include:

- pricing;
- role/approval logic;
- offer → order transformation;
- stock;
- deletion/restoration;
- order filtering;
- customer classification.

Do not write tests merely to increase coverage. Tests should protect meaningful behavior.

---

## 27.9 Visual changes

When changing UI:

- preserve mobile usability;
- inspect existing design patterns;
- reuse existing Material components where appropriate;
- avoid introducing inconsistent spacing/typography;
- consider loading/error/empty states;
- consider both supported languages;
- consider accessibility.

A visual improvement is not successful if it breaks another screen size.

### UI consistency rules

When adding a new interactive element to an existing view, match the visual style of equivalent controls already present in the application:

- **Dark container context** (`add-form-conteiner`, product cards): text must be `white`; borders must use `rgba(255, 255, 255, ...)` — not Bootstrap's `border-dark`, which is invisible on dark backgrounds.
- **Clickable non-button elements**: set `cursor: pointer` via CSS — Bootstrap 5 has no `cursor-pointer` utility class.
- **Tappable badges / unit toggles**: use the `.m2-unit-badge` pattern (white text, semi-transparent white border, `border-radius: 4px`) for any tap-to-cycle control rendered inside a dark container.
- Before shipping a UI change, visually compare the new element against the equivalent control on an existing screen (e.g. the M2 unit toggle in `selected-product` on `/offer/create`). The two should be perceptually consistent.

---

## 27.10 Angular upgrades

The planned Angular 19 → 21 migration should be treated as a dedicated project.

Before upgrading:

- inspect deprecated APIs;
- identify incompatible dependencies;
- identify test infrastructure issues;
- identify obsolete Angular patterns;
- clean up problematic architecture where useful.

During migration:

- keep changes reviewable;
- avoid unrelated feature changes;
- run tests/build/lint frequently;
- address migration warnings rather than suppressing them.

---

# 28. Recommended Feature Development Workflow

For a typical feature:

```text
1. Understand requirement
        ↓
1a. Invoke matching skills/plugins (angular-developer, supabase, context7, etc.)
        ↓
2. Read SPEC.md
        ↓
3. Inspect existing implementation
        ↓
4. Identify affected domain
        ↓
5. Inspect database/RLS
        ↓
6. Inspect state/services/components
        ↓
7. Plan minimal implementation
        ↓
8. Implement
        ↓
9. Add/update translations
        ↓
10. Add/update tests
        ↓
11. Run lint/typecheck/tests/build
        ↓
12. Review mobile UX
        ↓
13. Review authorization/security
        ↓
14. Update SPEC.md and CLAUDE.md if behavior or conventions changed
```

---

# 29. Definition of Done

A feature is not considered complete merely because the UI works in the happy path.

A feature is done when appropriate items below are satisfied:

- [ ] Requested functionality is implemented.
- [ ] Existing functionality remains intact.
- [ ] Authorization is correct.
- [ ] Supabase/RLS behavior is correct where applicable.
- [ ] Loading state exists.
- [ ] Error state exists.
- [ ] Empty state exists where applicable.
- [ ] Romanian translations exist.
- [ ] Hungarian translations exist.
- [ ] Mobile layout works.
- [ ] Accessibility has been considered.
- [ ] Existing relevant tests pass.
- [ ] New meaningful tests have been added where appropriate.
- [ ] TypeScript/build/lint checks pass where applicable.
- [ ] No unnecessary architecture was introduced.
- [ ] No unrelated refactoring was included.
- [ ] Documentation/specification has been updated if behavior changed.

---

# 30. Future Roadmap

The following features are planned or likely future work.

## High priority

### Angular 21 upgrade

Upgrade from Angular 19 to Angular 21 after appropriate refactoring and dependency preparation.

### Desktop UI

Introduce a dedicated desktop experience while retaining the mobile-first implementation.

### Multi-warehouse

Allow users to select their current warehouse and make stock/order data warehouse-aware.

### Ordered stock

Introduce incoming/ordered inventory.

### Delivery management

Expand order delivery status and provide administrators with an easy overview of delivery progress.

---

# 31. Future Architecture Direction

The application should gradually evolve toward a clear domain-oriented structure.

A possible conceptual organization is:

```text
src/
├── app/
│   ├── core/
│   │   ├── auth/
│   │   ├── guards/
│   │   ├── supabase/
│   │   └── ...
│   │
│   ├── shared/
│   │   ├── components/
│   │   ├── directives/
│   │   ├── pipes/
│   │   └── ...
│   │
│   ├── features/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── offers/
│   │   ├── orders/
│   │   ├── customers/
│   │   ├── products/
│   │   ├── settings/
│   │   └── deleted/
│   │
│   └── ...
│
└── ...
```

This is a direction, not a requirement to immediately reorganize the entire application.

Do not perform a large folder restructuring unless it provides a clear benefit.

---

# 32. Terminology

Use consistent terminology throughout the application.

| Concept       | Preferred English   | Romanian                | Hungarian           |
| ------------- | ------------------- | ----------------------- | ------------------- |
| Customer      | Customer            | Client                  | Ügyfél              |
| Product       | Product             | Produs                  | Termék              |
| Offer         | Offer               | Ofertă                  | Ajánlat             |
| Order         | Order               | Comandă                 | Rendelés            |
| Stock         | Stock               | Stoc                    | Készlet             |
| Delivered     | Delivered           | Livrat                  | Kiszállítva         |
| User          | User                | Utilizator              | Felhasználó         |
| Admin         | Admin               | Administrator           | Adminisztrátor      |
| Approval      | Approval            | Aprobare                | Jóváhagyás          |
| Warehouse     | Warehouse           | Depozit                 | Raktár              |
| Category      | Category            | Categorie               | Kategória           |
| Quality grade | Category (A/AB/B/T) | Categorie (calitate)    | Kategória (minőség) |
| Bundle (unit) | Bundle              | Balot / Legătură        | Köteg               |
| Reverse VAT   | Reverse-charge VAT  | Taxare inversă fără TVA | Fordított ÁFA       |

Use the project's existing translation terminology when it already differs from this table. Consistency is more important than literal translation.

---

# 33. Non-Goals

The following are not currently part of the core application unless explicitly requested:

- public customer-facing ordering;
- customer self-service accounts;
- online payments;
- accounting software replacement;
- full ERP functionality;
- CRM automation;
- delivery-driver application;
- automated logistics optimization.

The application is primarily an **internal depot sales, inventory, offer, and order management tool**.

---

# 34. Final Principles for AI Agents

When working on TomProdCom, follow these principles:

1. **Understand before editing.**
2. **Preserve existing business behavior.**
3. **Prefer existing patterns over new abstractions.**
4. **Keep business logic centralized.**
5. **Never rely on frontend security alone.**
6. **Treat Supabase RLS as a security boundary.**
7. **Keep mobile-first UX as the primary requirement.**
8. **Every user-facing feature must support Hungarian and Romanian.**
9. **Do not lose user-entered data during multi-step workflows.**
10. **Treat prices, stock, orders, and customer information as business-critical data.**
11. **Test meaningful business rules.**
12. **Avoid unrelated refactoring.**
13. **Make changes incrementally and keep them reviewable.**
14. **When behavior changes, update this specification.**
15. **When uncertain about an existing behavior, inspect the code and database before making assumptions.**

The goal is not simply to make the code compile.

The goal is to maintain a **reliable, secure, fast, intuitive, mobile-first business application that employees can use efficiently every day**.
