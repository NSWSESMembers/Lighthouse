// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { pickLgaFeatures } from './frao.js';

const lga = (lganame) => ({ type: 'Feature', properties: { lganame }, geometry: null });
const names = (features) => features.map(f => f.properties.lganame);

describe('pickLgaFeatures', () => {
  it('takes the exact council when a longer name also contains it', () => {
    const features = [lga('LIVERPOOL PLAINS'), lga('LIVERPOOL'), lga('NORTH SYDNEY'),
      lga('SYDNEY'), lga('UNINCORPORATED - SYDNEY HARBOUR AREA')];
    expect(names(pickLgaFeatures(['LIVERPOOL', 'SYDNEY', 'NORTH SYDNEY'], features)))
      .toEqual(['LIVERPOOL', 'NORTH SYDNEY', 'SYDNEY']);
  });

  it('falls back to the containing name when there is no exact match', () => {
    const features = [lga('CITY OF PARRAMATTA'), lga('SUTHERLAND SHIRE'), lga('LACHLAN'),
      lga('UPPER LACHLAN SHIRE'), lga('NAMBUCCA VALLEY')];
    expect(names(pickLgaFeatures(['Parramatta', 'SUTHERLAND', 'UPPER LACHLAN', 'NAMBUCCA'], features)))
      .toEqual(['CITY OF PARRAMATTA', 'SUTHERLAND SHIRE', 'UPPER LACHLAN SHIRE', 'NAMBUCCA VALLEY']);
  });

  it('does not add UPPER LACHLAN SHIRE for LACHLAN', () => {
    const features = [lga('LACHLAN'), lga('UPPER LACHLAN SHIRE')];
    expect(names(pickLgaFeatures(['LACHLAN'], features))).toEqual(['LACHLAN']);
  });

  it('returns nothing when no council matches', () => {
    expect(pickLgaFeatures(['NOWHERE'], [lga('SYDNEY')])).toEqual([]);
  });
});
