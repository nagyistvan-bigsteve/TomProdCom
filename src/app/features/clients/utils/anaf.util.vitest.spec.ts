import { describe, expect, it } from 'vitest';
import { AnafCompany, anafPhone, anafPrefill } from './anaf.util';

const company: AnafCompany = {
  cui: '14399840',
  name: 'DANTE INTERNATIONAL SA',
  address: 'MUNICIPIUL BUCUREŞTI, SECTOR 2, STR. GARA HERĂSTRĂU, NR.6',
  phone: '0264123456',
  regCom: 'J2002000372404',
  vatPayer: true,
  inactive: false,
};

const empty = { name: '', address: '', phone: '', tva: false };

describe('anafPrefill', () => {
  it('fills an empty form and ticks TVA for a VAT payer', () => {
    expect(anafPrefill(empty, company)).toEqual({
      name: company.name,
      address: company.address,
      phone: '0264123456',
      tva: true,
    });
  });

  it('overwrites what the form already has', () => {
    expect(
      anafPrefill({ name: 'Dante', address: 'Str. X 1', phone: '0744111222', tva: false }, company),
    ).toEqual({
      name: company.name,
      address: company.address,
      phone: '0264123456',
      tva: true,
    });
  });

  it('unticks TVA for a company that is not a VAT payer', () => {
    expect(anafPrefill({ ...empty, tva: true }, { ...company, vatPayer: false }).tva).toBe(false);
  });

  it('clears a field ANAF has no value for, so old data cannot pass for ANAF data', () => {
    const patch = anafPrefill(
      { name: 'Dante', address: 'Str. X 1', phone: '0744111222', tva: true },
      { ...company, name: '', address: '', phone: '' },
    );
    expect(patch).toEqual({ name: '', address: '', phone: '' });
  });

  it('clears the phone when ANAF\'s number does not pass the phone check', () => {
    expect(anafPrefill({ ...empty, phone: '0744111222' }, { ...company, phone: 'nu are' }).phone).toBe('');
  });

  it('returns nothing when the form already matches ANAF', () => {
    expect(
      anafPrefill({ name: company.name, address: company.address, phone: '0264123456', tva: true }, company),
    ).toEqual({});
  });
});

describe('anafPhone', () => {
  it('accepts a plain number', () => {
    expect(anafPhone('0264123456')).toBe('0264123456');
  });

  it('drops the separators ANAF uses inside a number', () => {
    expect(anafPhone('0264/123456')).toBe('0264123456');
    expect(anafPhone('0264.123.456')).toBe('0264123456');
  });

  it('takes the first of several numbers', () => {
    expect(anafPhone('0264 123 456, 0744 111 222')).toBe('0264 123 456');
    expect(anafPhone('0264123456;0744111222')).toBe('0264123456');
  });

  it('returns empty for no number or text', () => {
    expect(anafPhone('')).toBe('');
    expect(anafPhone('nu are')).toBe('');
  });
});
