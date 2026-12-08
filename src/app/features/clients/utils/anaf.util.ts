/**
 * Company data returned by the `anaf-cui` Edge Function
 * (supabase/functions/anaf-cui/index.ts; keep the two in sync).
 */
export interface AnafCompany {
  cui: string;
  name: string;
  address: string;
  /** As ANAF stores it; often empty or in a free format ("0264/123456"). */
  phone: string;
  regCom: string;
  /** Registered for VAT ("plătitor de TVA"). */
  vatPayer: boolean;
  /** Declared inactive by ANAF. */
  inactive: boolean;
}

export type AnafLookupResult =
  | { found: true; company: AnafCompany }
  | { found: false };

/** Phone numbers accepted by the client form (international formats allowed). */
export const CLIENT_PHONE_PATTERN =
  /^(?:\+|00)?\d{1,3}[\s\-]?\(?\d{1,4}\)?([\s\-]?\d{2,4}){2,4}$/;

/** The client form fields the ANAF lookup may fill. */
export interface AnafPrefillTarget {
  name: string;
  address: string;
  /** The first phone field. */
  phone: string;
  tva: boolean;
}

/**
 * ANAF's phone in the form's format, or '' when it has none we can use.
 * Takes the first of several numbers ("0264/123456, 0744..."), drops the
 * separators ANAF uses inside a number ("/", ".") and checks the phone pattern.
 */
export function anafPhone(raw: string): string {
  const first = (raw ?? '').split(/[,;]/)[0].replace(/[/.]/g, '').replace(/\s+/g, ' ').trim();
  return CLIENT_PHONE_PATTERN.test(first) ? first : '';
}

/**
 * What the ANAF lookup changes in the client form (SPEC.md §6.2). Pressing the
 * search button means "take ANAF's data": name, address and the first phone are
 * replaced by ANAF's values, and the TVA box follows ANAF's VAT registration.
 * A field ANAF has no value for keeps what the form has. The user can still
 * edit everything before saving. Returns only the fields that change.
 */
export function anafPrefill(
  current: AnafPrefillTarget,
  company: AnafCompany,
): Partial<AnafPrefillTarget> {
  const patch: Partial<AnafPrefillTarget> = {};
  const phone = anafPhone(company.phone);

  if (company.name && company.name !== current.name) patch.name = company.name;
  if (company.address && company.address !== current.address) patch.address = company.address;
  if (phone && phone !== current.phone) patch.phone = phone;
  if (company.vatPayer !== current.tva) patch.tva = company.vatPayer;

  return patch;
}
