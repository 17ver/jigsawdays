// ตรวจผลลัพธ์ของ npm run build: ใช้ฐานจริงเท่านั้น ไม่มีของ staging และไม่มีกุญแจฝั่งเซิร์ฟเวอร์หลุดไปหน้าเว็บ
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const text = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && !/\.(?:png|woff2)$/i.test(entry.name))
  .map(entry => readFileSync(join(entry.parentPath, entry.name), 'utf8')).join('\n');
assert(text.includes('ofwaakudifnpnxdnbbjz'), 'Production database reference missing');
assert(!text.includes('fbahhwksbrweteydvpfn'), 'Staging database reference found in production build');
assert(!/sb_secret_[A-Za-z0-9]|SLIPOK_API_KEY|SLIPOK_BRANCH_ID/.test(text), 'Server-side secret reference found in production build');
for (const jwt of text.match(/eyJ[\w-]{10,}\.eyJ[\w-]{10,}/g) ?? []) {
  assert(!Buffer.from(jwt.split('.')[1], 'base64url').toString().includes('service_role'), 'service_role key found in production build');
}
const headers = readFileSync('dist/_headers', 'utf8');
for (const name of ['Strict-Transport-Security', "frame-ancestors 'none'", 'X-Frame-Options: DENY', 'X-Content-Type-Options: nosniff']) {
  assert(headers.includes(name), 'Security header missing: ' + name);
}
// ไม่มี 404.html = Cloudflare Pages ตอบหน้าแอปแทนไฟล์ที่ไม่มี แล้วเบราว์เซอร์จำไฟล์เสียไว้ (แอปสะดุดหลังขึ้นรุ่นใหม่)
assert(existsSync('dist/404.html'), '404.html missing');
console.log('Production build verified: production database only, no server-side secrets, security headers present.');
