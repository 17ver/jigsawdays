import { describe, expect, it } from 'vitest';
import { COMPANIONS, companionAsset, companionForDay } from '../src/lib/companions';

describe('companion daily rotation', () => {
  it('stays stable for the same calendar day', () => {
    expect(companionForDay('2027-01-01')).toEqual(companionForDay('2027-01-01'));
  });
  it('rotates through exactly five characters over five days', () => {
    const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'];
    expect(new Set(days.map(day => companionForDay(day).id)).size).toBe(5);
    expect(companionForDay('2027-01-06')).toEqual(companionForDay('2027-01-01'));
  });
  it('uses only bundled relative image paths', () => {
    for (const friend of COMPANIONS) {
      expect(companionAsset(friend, 'greet')).toBe('./characters/' + friend.id + '-greet.webp');
      expect(companionAsset(friend, 'celebrate')).toBe('./characters/' + friend.id + '-celebrate.webp');
    }
  });
});
