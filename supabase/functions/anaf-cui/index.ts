// Looks up a Romanian company by CUI in ANAF's public VAT-payer web service
// and returns the few fields the client form pre-fills (SPEC.md §6.2).
//
// Why a proxy: ANAF sends no CORS headers, so the browser cannot call it.
// Only signed-in, approved users may use it (same rule as RLS), so it is not
// an open proxy to ANAF. ANAF allows 1 request/second; the app calls this only
// when a user presses the lookup button.
//
// Deploy to staging and production: see supabase/README.md "Edge Functions".

import { createClient } from 'npm:@supabase/supabase-js@2';

/** ANAF retires old versions; check https://static.anaf.ro/static/10/Anaf/Informatii_R/Servicii_web/ for the current one. */
const ANAF_URL = 'https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva';
const ANAF_TIMEOUT_MS = 8000;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export interface AnafCompany {
  cui: string;
  name: string;
  address: string;
  /** As ANAF stores it; often empty. The app checks and cleans it. */
  phone: string;
  regCom: string;
  vatPayer: boolean;
  inactive: boolean;
}

export type AnafLookupResult =
  | { found: true; company: AnafCompany }
  | { found: false };

/** The new publishable key; the legacy anon key only while a project still has it (legacy keys end with 2026). */
function publishableKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    if (typeof keys.default === 'string') return keys.default;
  } catch {
    // fall through to the legacy key
  }
  return Deno.env.get('SUPABASE_ANON_KEY')!;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** "ro 3124 1122" → 31241122; null when it is not 2–10 digits. */
function parseCui(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^(RO)?(\d{2,10})$/.exec(value.replace(/\s+/g, '').toUpperCase());
  return match ? Number(match[2]) : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Registered-office address from its parts, for the rare answer without `date_generale.adresa`. */
function officeAddress(office: Record<string, unknown> | undefined): string {
  if (!office) return '';
  const street = [text(office.sdenumire_Strada), text(office.snumar_Strada)]
    .filter(Boolean)
    .join(' nr. ');
  return [
    text(office.sdenumire_Judet),
    text(office.sdenumire_Localitate),
    street,
    text(office.sdetalii_Adresa),
  ]
    .filter(Boolean)
    .join(', ');
}

// deno-lint-ignore no-explicit-any
function toCompany(entry: any): AnafCompany {
  const general = entry?.date_generale ?? {};
  return {
    cui: String(general.cui ?? ''),
    name: text(general.denumire),
    address: text(general.adresa) || officeAddress(entry?.adresa_sediu_social),
    phone: text(general.telefon),
    regCom: text(general.nrRegCom),
    vatPayer: entry?.inregistrare_scop_Tva?.scpTVA === true,
    inactive: entry?.stare_inactiv?.statusInactivi === true,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const authorization = req.headers.get('Authorization');
  if (!authorization) return json({ error: 'unauthorized' }, 401);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey(), {
    global: { headers: { Authorization: authorization } },
  });

  const token = authorization.replace(/^Bearer\s+/i, '');
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401);

  // Check the flag itself: "Users can read their own profile" lets every
  // signed-in user see their own row, so a row alone does not mean approved.
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('approved')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (profileError) return json({ error: 'unavailable' }, 500);
  if (profile?.approved !== true) return json({ error: 'forbidden' }, 403);

  const body = await req.json().catch(() => null);
  const cui = parseCui(body?.cui);
  if (cui === null) return json({ error: 'invalid_cui' }, 400);

  const today = new Date().toISOString().slice(0, 10);

  let anaf: Response;
  try {
    anaf = await fetch(ANAF_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ cui, data: today }]),
      signal: AbortSignal.timeout(ANAF_TIMEOUT_MS),
    });
  } catch (error) {
    console.error('ANAF request failed', error);
    return json({ error: 'unavailable' }, 502);
  }

  // ANAF answers 404 (with the usual body, `notFound` filled) when it knows none of the CUIs
  if (!anaf.ok && anaf.status !== 404) {
    console.error('ANAF answered', anaf.status);
    return json({ error: 'unavailable' }, 502);
  }

  const answer = await anaf.json().catch(() => null);
  const entry = Array.isArray(answer?.found) ? answer.found[0] : undefined;

  if (!entry) {
    if (Array.isArray(answer?.notFound)) return json({ found: false } satisfies AnafLookupResult);
    console.error('Unexpected ANAF answer', JSON.stringify(answer)?.slice(0, 500));
    return json({ error: 'unavailable' }, 502);
  }

  return json({ found: true, company: toCompany(entry) } satisfies AnafLookupResult);
});
