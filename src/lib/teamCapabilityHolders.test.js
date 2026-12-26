import { describe, expect, it } from 'vitest';
import { capabilityHoverText } from './teamCapabilityHolders.js';

const chainsaw = { Id: 11, Name: 'CL1-ACC', Description: 'Chainsaw Level 1 (Cross cut) Operator' };
const floodRescue = { Id: 22, Name: 'FR1', Description: 'Flood Rescue Level 1' };

const member = (FullName, ...PersonCapabilityTags) => ({ Person: { FullName, PersonCapabilityTags } });

describe('capabilityHoverText', () => {
  it('lists the one member who holds the capability', () => {
    const members = [member('Citizen, Jane', floodRescue, chainsaw), member('Sample, Alex', floodRescue)];
    expect(capabilityHoverText({ tag: chainsaw, count: 1 }, members)).toBe(
      'Chainsaw Level 1 (Cross cut) Operator (1)\n- Citizen, Jane',
    );
  });

  it('sorts several holders by name without reordering the members', () => {
    const members = [member('Sample, Alex', chainsaw), member('Citizen, Jane', chainsaw), member('Example, Sam', chainsaw)];
    const before = [...members];
    expect(capabilityHoverText({ tag: chainsaw, count: 3 }, members)).toBe(
      'Chainsaw Level 1 (Cross cut) Operator (3)\n- Citizen, Jane\n- Example, Sam\n- Sample, Alex',
    );
    expect(members).toEqual(before);
  });

  it('matches on the tag id, not the same tag object', () => {
    expect(capabilityHoverText({ tag: chainsaw, count: 1 }, [member('Citizen, Jane', { Id: 11 })])).toContain(
      '- Citizen, Jane',
    );
  });

  it('includes members with an End Time, as Beacon counts them', () => {
    const finished = { ...member('Citizen, Jane', chainsaw), TimeOff: () => '2026-01-01T10:00:00' };
    expect(capabilityHoverText({ tag: chainsaw, count: 1 }, [finished])).toContain('- Citizen, Jane');
  });

  it('shows only the name and count when nobody holds it', () => {
    const firstLine = 'Chainsaw Level 1 (Cross cut) Operator (0)';
    expect(capabilityHoverText({ tag: chainsaw, count: 0 }, [member('Sample, Alex', floodRescue)])).toBe(firstLine);
    expect(capabilityHoverText({ tag: chainsaw, count: 0 }, [])).toBe(firstLine);
  });

  it('copes with missing members, people, names and tags', () => {
    const members = [
      null,
      {},
      { Person: null },
      { Person: { FullName: 'Sample, Alex' } },
      { Person: { FullName: 'Example, Sam', PersonCapabilityTags: null } },
      { Person: { PersonCapabilityTags: [chainsaw] } },
      member('Citizen, Jane', null, chainsaw),
    ];
    expect(capabilityHoverText({ tag: chainsaw, count: 1 }, members)).toBe(
      'Chainsaw Level 1 (Cross cut) Operator (1)\n- Citizen, Jane',
    );
    expect(capabilityHoverText({ tag: chainsaw, count: 1 }, undefined)).toBe(
      'Chainsaw Level 1 (Cross cut) Operator (1)',
    );
  });
});
