import { describe, expect, it } from 'vitest';
import { COMPANIONS, COMPANION_LINES, companionAsset, companionForDay, companionLineIndex, companionMessage, bannerSituation, rewardSituation, isCompanionEvening } from '../src/lib/companions';

describe('companion daily rotation and dialogue', () => {
  it('contains 175 unique approved lines', () => {
    const all = COMPANIONS.flatMap(friend => {
      const groups = Object.values(COMPANION_LINES[friend.id]);
      expect(groups).toHaveLength(7);
      for (const group of groups) expect(group).toHaveLength(5);
      return groups.flatMap(group => [...group]);
    });
    expect(all).toHaveLength(175);
    expect(new Set(all).size).toBe(175);
  });
  it('stays stable and rotates across five characters and five visits', () => {
    const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'];
    expect(new Set(days.map(day => companionForDay(day).id)).size).toBe(5);
    const day = '2027-01-01';
    const friend = companionForDay(day);
    expect(companionMessage(friend, 'greet', companionLineIndex(day))).toEqual(companionMessage(friend, 'greet', companionLineIndex(day)));
    const visits = ['2027-01-01', '2027-01-06', '2027-01-11', '2027-01-16', '2027-01-21'];
    expect(visits.every(d => companionForDay(d).id === friend.id)).toBe(true);
    expect(new Set(visits.map(d => companionLineIndex(d))).size).toBe(5);
  });
  it('uses bundled relative image paths and cycles feedback', () => {
    for (const friend of COMPANIONS) {
      for (const pose of ['greet','celebrate','happy','comfort','reflect','rest'] as const) {
        expect(companionAsset(friend, pose)).toBe('./characters/' + friend.id + '-' + pose + '.webp');
      }
      const messages = Array.from({length: 6}, (_, i) => companionMessage(friend, 'done', i));
      expect(new Set(messages.slice(0, 5).map(m => m.line)).size).toBe(5);
      expect(messages[5]).toEqual(messages[0]);
    }
  });
  it('prioritizes missed, diary, rest, completed image, then greeting', () => {
    const base = { missed: false, evening: false, diaryWritten: false, allDone: false, anyDone: false };
    expect(bannerSituation(base)).toBe('greet');
    expect(bannerSituation({...base, anyDone: true})).toBeUndefined();
    expect(bannerSituation({...base, anyDone: true, allDone: true})).toBe('allDone');
    expect(bannerSituation({...base, evening: true, diaryWritten: true, allDone: true, anyDone: true})).toBe('rest');
    expect(bannerSituation({...base, evening: true, diaryWritten: false, allDone: true, anyDone: true})).toBe('diary');
    expect(bannerSituation({...base, evening: true, missed: true, allDone: true, anyDone: true})).toBe('missed');
  });
  it('separates gold from daily completion and light feedback', () => {
    expect(rewardSituation('short', true, false)).toBe('done');
    expect(rewardSituation('full', false, true)).toBe('allDone');
    expect(rewardSituation('short', false, true)).toBe('allDone');
    expect(rewardSituation('short', false, false)).toBe('light');
    expect(rewardSituation('full', false, false)).toBe('done');
  });
  it('uses Bangkok 20:00 for evening dialogue', () => {
    expect(isCompanionEvening(new Date('2027-01-01T12:59:00Z'))).toBe(false);
    expect(isCompanionEvening(new Date('2027-01-01T13:00:00Z'))).toBe(true);
    expect(isCompanionEvening(new Date('2027-01-01T17:00:00Z'))).toBe(false);
  });
});
