import { inject, Injectable } from '@angular/core';
import { SupabaseService } from '@core/services/supabase.service';
import { unwrapResult } from '@core/services/supabase-result.util';
import { normalizeCui } from '@core/guards/cuiValidator';
import { AnafLookupResult } from '@features/clients/utils/anaf.util';

/**
 * Company lookup by CUI in ANAF's public register, through the `anaf-cui`
 * Edge Function (ANAF cannot be called from the browser: no CORS).
 */
@Injectable({ providedIn: 'root' })
export class AnafService {
  private readonly supabase = inject(SupabaseService);

  /** Rejects when ANAF or the function is unavailable; `found: false` when ANAF does not know the CUI. */
  async lookup(cui: string): Promise<AnafLookupResult> {
    return unwrapResult(
      await this.supabase.client.functions.invoke<AnafLookupResult>('anaf-cui', {
        body: { cui: normalizeCui(cui) },
      }),
    ) as AnafLookupResult;
  }
}
