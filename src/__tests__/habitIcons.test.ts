import { describe, expect, it } from 'vitest';
import { DEFAULT_HABIT_ICON, guessHabitIcon, HABIT_ICONS, habitIconOf, isHabitIcon } from '../lib/habitIcons';
import { sampleHabits } from '../db/db';
import { HABIT_PACKS } from '../lib/templates';

describe('ไอคอนนิสัย', () => {
  it('ทุก id มีไฟล์ SVG และไม่ซ้ำ', () => {
    const ids = HABIT_ICONS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    const files = Object.keys(import.meta.glob('../assets/habit-icons/*.svg')).map((p) => p.replace(/^.*\/(.+)\.svg$/, '$1'));
    expect(files.sort()).toEqual([...ids].sort());
  });

  it('เดาไอคอนจากชื่อนิสัยตั้งต้น', () => {
    const icons = sampleHabits('2026-12-24').map((h) => habitIconOf(h));
    expect(icons).toEqual(['droplet', 'person_cartwheeling', 'notebook', 'person_walking', 'books']);
  });

  it('เดาจากคำที่เจาะจงก่อน', () => {
    expect(guessHabitIcon('วางมือถือก่อนนอน 30 นาที')).toBe('no_mobile_phones');
    expect(guessHabitIcon('เข้านอนก่อนห้าทุ่ม')).toBe('bed');
    expect(guessHabitIcon('หลังกินข้าว เดิน 10 นาที')).toBe('person_walking');
    expect(guessHabitIcon('งดน้ำหวาน น้ำอัดลม')).toBe('cup_with_straw');
    expect(guessHabitIcon('ดื่มน้ำหลังตื่นนอน')).toBe('droplet');
    expect(guessHabitIcon('รับแดดเช้า 10 นาที')).toBe('sunrise');
    expect(guessHabitIcon('อะไรก็ไม่รู้')).toBe(DEFAULT_HABIT_ICON);
  });

  it('ชุดนิสัยแนะนำได้ไอคอนที่มีจริงทุกข้อ', () => {
    for (const p of HABIT_PACKS) for (const t of p.habits) expect(isHabitIcon(guessHabitIcon(t.name))).toBe(true);
  });

  it('ใช้ไอคอนที่เลือกไว้ก่อน ถ้า id ไม่รู้จักให้เดาจากชื่อแทน', () => {
    expect(habitIconOf({ name: 'ดื่มน้ำ', icon: 'star' })).toBe('star');
    expect(habitIconOf({ name: 'ดื่มน้ำ', icon: 'unicorn' })).toBe('droplet');
  });
});
