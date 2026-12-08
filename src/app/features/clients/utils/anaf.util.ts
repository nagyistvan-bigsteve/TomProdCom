/**
 * Company data returned by the `anaf-cui` Edge Function
 * (supabase/functions/anaf-cui/index.ts; keep the two in sync).
 */
export interface AnafCompany {
  cui: string;
  name: string;
  address: string;
  regCom: string;
  /** Registered for VAT ("plătitor de TVA"). */
  vatPayer: boolean;
  /** Declared inactive by ANAF. */
  inactive: boolean;
}

export type AnafLookupResult =
  | { found: true; company: AnafCompany }
  | { found: false };

/** The client form fields the ANAF lookup may fill. */
export interface AnafPrefillTarget {
  name: string;
  address: string;
  tva: boolean;
}

/**
 * What the ANAF lookup changes in the client form (SPEC.md §6.2): it fills only
 * fields that are still empty and never overwrites what the user typed. A VAT
 * payer gets the TVA box ticked as a suggestion; an unticked box is never
 * ticked off again. Returns only the fields that change.
 */
export function anafPrefill(
  current: AnafPrefillTarget,
  company: AnafCompany,
): Partial<AnafPrefillTarget> {
  const patch: Partial<AnafPrefillTarget> = {};

  if (!current.name.trim() && company.name) patch.name = company.name;
  if (!current.address.trim() && company.address) patch.address = company.address;
  if (!current.tva && company.vatPayer) patch.tva = true;

  return patch;
}
