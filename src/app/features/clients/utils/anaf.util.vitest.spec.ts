import { describe, expect, it } from 'vitest';
import { AnafCompany, anafPrefill } from './anaf.util';

const company: AnafCompany = {
  cui: '14399840',
  name: 'DANTE INTERNATIONAL SA',
  address: 'MUNICIPIUL BUCUREŞTI, SECTOR 2, STR. GARA HERĂSTRĂU, NR.6',
  regCom: 'J2002000372404',
  vatPayer: true,
  inactive: false,
};

const empty = { name: '', address: '', tva: false };

describe('anafPrefill', () => {
  it('fills empty name and address and ticks TVA for a VAT payer', () => {
    expect(anafPrefill(empty, company)).toEqual({
      name: company.name,
      address: company.address,
      tva: true,
    });
  });

  it('never overwrites typed name or address', () => {
    expect(
      anafPrefill({ name: 'Dante', address: 'Str. X 1', tva: false }, company),
    ).toEqual({ tva: true });
  });

  it('treats whitespace-only fields as empty', () => {
    expect(anafPrefill({ ...empty, name: '   ' }, company).name).toBe(company.name);
  });

  it('does not tick TVA for a company that is not a VAT payer', () => {
    expect(anafPrefill(empty, { ...company, vatPayer: false })).not.toHaveProperty('tva');
  });

  it('does not untick a TVA box the user ticked', () => {
    expect(
      anafPrefill({ ...empty, tva: true }, { ...company, vatPayer: false }),
    ).not.toHaveProperty('tva');
  });

  it('returns nothing when ANAF has no data for an empty field', () => {
    expect(
      anafPrefill(empty, { ...company, name: '', address: '', vatPayer: false }),
    ).toEqual({});
  });

  it('returns nothing when everything is already filled', () => {
    expect(
      anafPrefill({ name: 'A', address: 'B', tva: true }, company),
    ).toEqual({});
  });
});
