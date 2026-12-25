import { describe, expect, it } from 'vitest';
import { DEFAULT_HABIT_ICON, guessHabitIcon, HABIT_ICONS, habitIconOf, isHabitIcon } from '../lib/habitIcons';
import { sampleHabits } from '../db/db';
import { HABIT_PACKS } from '../lib/templates';
import { parseBackup } from '../lib/backup';
import { habitsAreSamples } from '../sync/engine';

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
    expect(guessHabitIcon('วางมือถือก่อนนอน 30 นาที')).toBe('mobile_phone_off');
    expect(guessHabitIcon('เข้านอนก่อนห้าทุ่ม')).toBe('bed');
    expect(guessHabitIcon('หลังกินข้าว เดิน 10 นาที')).toBe('person_walking');
    expect(guessHabitIcon('งดน้ำหวาน น้ำอัดลม')).toBe('cup_with_straw');
    expect(guessHabitIcon('ดื่มน้ำหลังตื่นนอน')).toBe('droplet');
    expect(guessHabitIcon('รับแดดเช้า 10 นาที')).toBe('sunrise');
    expect(guessHabitIcon('อะไรก็ไม่รู้')).toBe(DEFAULT_HABIT_ICON);
    expect(guessHabitIcon('ทำอาหารกินเอง')).toBe('fork_and_knife_with_plate');
    expect(guessHabitIcon('ทักเพื่อนเก่า 1 คน')).toBe('handshake');
    expect(guessHabitIcon('สร้างคอนเนกชันใหม่')).toBe('busts_in_silhouette');
    expect(guessHabitIcon('ดูหนังสือก่อนสอบ')).toBe('books');
    expect(guessHabitIcon('ดูหนังกับครอบครัว')).toBe('clapper_board');
    expect(guessHabitIcon('เล่นหมากรุก')).toBe('chess_pawn');
    expect(guessHabitIcon('เล่นเกมไม่เกิน 1 ชั่วโมง')).toBe('video_game');
    expect(guessHabitIcon('เย็บผ้า 15 นาที')).toBe('yarn');
    expect(guessHabitIcon('ให้อาหารเต่า')).toBe('turtle');
    expect(guessHabitIcon('เล่นกับแฮมสเตอร์')).toBe('hamster');
    expect(guessHabitIcon('ให้อาหารไก่ เก็บไข่')).toBe('chicken');
    expect(guessHabitIcon('ให้อาหารเป็ด')).toBe('duck');
    expect(guessHabitIcon('อาบน้ำควาย')).toBe('water_buffalo');
    expect(guessHabitIcon('รีดนมวัว')).toBe('cow');
    expect(guessHabitIcon('ขี่ม้า 30 นาที')).toBe('horse');
    expect(guessHabitIcon('ให้อาหารงู')).toBe('snake');
    // ไม่เดาเป็นสัตว์จากคำที่เป็นอาหารหรือคำอื่น
    expect(guessHabitIcon('กินอกไก่ มื้อเที่ยง')).toBe('poultry_leg');
    expect(guessHabitIcon('ลดเนื้อแดง')).toBe('cut_of_meat');
    expect(guessHabitIcon('กินปลาสัปดาห์ละ 2 ครั้ง')).toBe('grilled_fish');
    expect(guessHabitIcon('กินข้าวราดแกงเขียวหวาน')).toBe('thai_curry_rice');
    expect(guessHabitIcon('ทำแกงจืด')).toBe('steaming_bowl');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'sushi' })).toBe('grilled_fish');
    expect(guessHabitIcon('ให้อาหารปลา')).toBe('tropical_fish');
    expect(guessHabitIcon('กินกุ้งแทนของทอด')).toBe('fried_shrimp');
    expect(guessHabitIcon('ลดเนื้อวัว')).toBe('cut_of_meat');
    expect(guessHabitIcon('ฝึกม้าโยกไม้')).not.toBe('horse');
    expect(guessHabitIcon('งานไม้ DIY')).toBe('hammer_and_wrench');
  });

  it('ชุดนิสัยแนะนำได้ไอคอนที่มีจริงทุกข้อ', () => {
    for (const p of HABIT_PACKS) for (const t of p.habits) expect(isHabitIcon(guessHabitIcon(t.name))).toBe(true);
  });

  it('ใช้ไอคอนที่เลือกไว้ก่อน ถ้า id ไม่รู้จักให้เดาจากชื่อแทน', () => {
    expect(habitIconOf({ name: 'ดื่มน้ำ', icon: 'rocket' })).toBe('rocket');
    expect(habitIconOf({ name: 'ดื่มน้ำ', icon: 'unicorn' })).toBe('droplet');
    // ไอคอนที่เอาออกไปแล้ว ใช้ไอคอนใกล้เคียงแทน
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'hot_beverage' })).toBe('teacup_without_handle');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'mango' })).toBe('red_apple');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'cooking' })).toBe('fork_and_knife_with_plate');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'sewing_needle' })).toBe('yarn');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'check_mark_button' })).toBe('direct_hit');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'prayer_beads' })).toBe('folded_hands');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'people_hugging' })).toBe('hugging_face');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'pencil' })).toBe('writing_hand');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'sun' })).toBe('sunrise');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'star' })).toBe('sparkles');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'coconut' })).toBe('beverage_box');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'coin' })).toBe('money_bag');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'lotus' })).toBe('sunflower');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'tennis' })).toBe('badminton');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'night_with_stars' })).toBe('crescent_moon');
    expect(habitIconOf({ name: 'อะไรก็ได้', icon: 'glass_of_milk' })).toBe('cup_with_straw');
  });

  it('ชื่อนิสัยไทยที่ใช้จริง และคำที่อาจจับผิด', () => {
    const cases: [string, string][] = [
      ['', DEFAULT_HABIT_ICON],
      ['   ', DEFAULT_HABIT_ICON],
      ['ลดน้ำหนัก 2 กิโล', 'flexed_biceps'],
      ['ชั่งน้ำหนักตอนเช้า', 'flexed_biceps'],
      ['ยกน้ำหนัก 20 นาที', 'person_lifting_weights'],
      ['กินยาตามเวลา', 'pill'],
      ['ทานข้าวเช้า', 'steaming_bowl'],
      ['ลดหวาน', 'cup_with_straw'],
      ['ดื่มชาเขียว', 'teacup_without_handle'],
      ['เดินชายหาด', 'person_walking'],
      ['ไหว้พระก่อนนอน', 'folded_hands'],
      ['ทาครีมกันแดด', 'lotion_bottle'],
      ['โทรหาแม่', 'telephone_receiver'],
      ['ฝึกภาษาอังกฤษ 15 นาที', 'input_latin_letters'],
      ['ท่องศัพท์วันละ 5 คำ', 'input_latin_letters'],
      ['ฝึกคิดเลขในใจ', 'abacus'],
      ['อ่านเรื่องวิทยาศาสตร์', 'books'],
      ['ดูสารคดีวิทยาศาสตร์', 'microscope'],
      ['วางแผนเที่ยว', 'globe_showing_asia_australia'],
      ['จัดกระเป๋าเดินทาง', 'luggage'],
      ['ขึ้นดอยเที่ยว', 'mountain'],
      ['ไปตั้งแคมป์', 'camping'],
      ['กอดคนในครอบครัว', 'hugging_face'],
      ['บอกรักคนในบ้าน', 'heart_hands'],
      ['ดื่มกาแฟไม่เกินวันละแก้ว', 'teacup_without_handle'],
      ['ดื่มน้ำมะนาวอุ่น', 'lemon'],
      ['กินธัญพืชมื้อเช้า', 'sheaf_of_rice'],
      ['เปลี่ยนเป็นข้าวกล้อง', 'sheaf_of_rice'],
      ['นวดคอบ่าไหล่', 'person_getting_massage'],
      ['สวดมนต์ก่อนนอน', 'folded_hands'],
      ['ไปวัดทำบุญ', 'hindu_temple'],
      ['ใส่บาตรตอนเช้า', 'hindu_temple'],
      ['เลิกบุหรี่', 'no_smoking'],
      ['เล่นแบดกับเพื่อน', 'badminton'],
      ['กินกล้วยหลังออกกำลัง', 'person_lifting_weights'],
      ['ฟังพอดแคสต์', 'headphone'],
      ['ปั้นเซรามิก', 'amphora'],
      ['แยกขยะ', 'recycling_symbol'],
      ['พักสายตาทุก 20 นาที', 'eyes'],
      ['ขับถ่ายตอนเช้า', 'toilet'],
      ['กินไข่วันละฟอง', 'egg'],
      ['ร้องเพลงคาราโอเกะ', 'microphone'],
      ['ตีเทนนิส', 'badminton'],
      ['ชกมวยไทย', 'boxing_glove'],
      ['จดรายรับรายจ่าย', 'receipt'],
      ['ดื่มน้ำมะพร้าว', 'beverage_box'],
      ['เดินป่าวันหยุด', 'hiking_boot'],
      ['หายใจช้า ๆ ผ่อนคลาย 5 นาที', 'wind_face'],
      ['ฝึกปล่อยวาง', 'leaf_fluttering_in_wind'],
      ['เล่นกับลูก 15 นาที', 'teddy_bear'],
      ['กินขนมปังโฮลวีต', 'bread'],
      ['จ่ายตลาดเอง', 'shopping_cart'],
      ['อ่านข่าว 10 นาที', 'newspaper'],
      ['ซักผ้า', 'basket'],
      ['พาหมาเดินเล่น', 'dog'],
      ['ให้อาหารแมว', 'cat'],
      ['เลี้ยงปลา', 'tropical_fish'],
      ['ให้อาหารนก', 'bird'],
      ['เล่นกับกระต่าย', 'rabbit'],
      ['ดูแลสัตว์เลี้ยง', 'paw_prints'],
      ['ทบทวนเป้าหมาย', 'direct_hit'],
      ['อดทนกับลูก', 'house_with_garden'],
      ['กินปลาแทนเนื้อ', 'grilled_fish'],
      ['ล้างจานหลังกินข้าว', 'sponge'],
      ['ถูบ้าน', 'bucket'],
      ['กวาดบ้าน', 'broom'],
      ['ทำความสะอาดห้องน้ำ', 'bubbles'],
      ['ขับรถอย่างใจเย็น', 'automobile'],
      ['ล้างรถ', 'automobile'],
      ['ฝึกความสามารถใหม่', 'puzzle_piece'],
      ['ทาครีม skincare', 'lotion_bottle'],
      ['กินกล้วย 1 ลูก', 'red_apple'],
      ['Drink water', 'droplet'],
      ['Morning run', 'person_running'],
      ['meditation', 'person_in_lotus_position'],
    ];
    for (const [name, icon] of cases) expect(guessHabitIcon(name), name).toBe(icon);
  });

  it('ไฟล์สำรองเก็บไอคอนไว้ ถ้าไม่มีก็ยังกู้คืนได้', () => {
    const file = (h: object) =>
      JSON.stringify({ app: 'jigsawdays', version: 1, exportedAt: '', data: { identity: null, habits: [h], logs: [], diaries: [], weeklyReflections: [] } });
    const base = { id: 'a', name: 'ดื่มน้ำ', startDate: '2026-12-01' };
    expect(parseBackup(file({ ...base, icon: 'rocket' })).data.habits[0].icon).toBe('rocket');
    expect(parseBackup(file(base)).data.habits[0].icon).toBeUndefined();
    expect(parseBackup(file({ ...base, icon: 42 })).data.habits[0].icon).toBeUndefined();
  });

  it('เลือกไอคอนให้นิสัยตั้งต้น = ใช้งานแล้ว (ล็อกอินต้องถามก่อนแทนที่)', () => {
    const habits = sampleHabits('2026-12-24');
    expect(habitsAreSamples(habits)).toBe(true);
    expect(habitsAreSamples(habits.map((h, i) => (i === 0 ? { ...h, icon: 'rocket' } : h)))).toBe(false);
  });
});
