// ช่องทางติดต่อท้ายหน้า "วันนี้" และ "Sync & Share" (หมอนัทขอ 2026-12-16)
import { IS_STAGING_BUILD, LINE_OA_URL } from '../config';

export const CONTACT_EMAIL = 'sappaya.co@gmail.com';

export function ContactFooter() {
  if (IS_STAGING_BUILD) return null;
  return (
    <footer className="contact-footer">
      <span className="contact-label">ติดต่อทีมงาน</span>
      <a href={LINE_OA_URL} target="_blank" rel="noopener">
        LINE OA : @sappaya
      </a>
      <span className="contact-or">หรือ</span>
      <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </footer>
  );
}
