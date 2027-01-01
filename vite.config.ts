/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

// Content-Security-Policy (ตรวจความปลอดภัย 2026-12-17): ใส่เป็น <meta>; ส่วนที่ <meta> ทำไม่ได้ (frame-ancestors, HSTS ฯลฯ) อยู่ใน public/_headers
// อนุญาตเฉพาะสคริปต์ของแอปเอง + Cloudflare Web Analytics และส่งข้อมูลได้แค่ Supabase ของเรา + Cloudflare
// ใส่ตอน build เท่านั้น (ตอน dev Vite ใช้ inline script) — เพิ่มบริการภายนอกใหม่ต้องเพิ่มโดเมนที่นี่ด้วย
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://ofwaakudifnpnxdnbbjz.supabase.co wss://ofwaakudifnpnxdnbbjz.supabase.co https://cloudflareinsights.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const cspMeta = (staging: boolean): Plugin => ({
  name: 'jigsawdays-csp',
  apply: 'build',
  transformIndexHtml: (html) => ({
    html: staging ? html.replace(/<script\b[^>]*src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js"[^>]*><\/script>/g, '') : html,
    tags: [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: staging ? CSP.replaceAll('ofwaakudifnpnxdnbbjz', 'fbahhwksbrweteydvpfn') : CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head' },
    ...(staging ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex,nofollow' } }] : []),
    ],
  }),
});

export default defineConfig(({ mode }) => ({
  // ใช้ path แบบ relative เพื่อให้ deploy ใต้โฟลเดอร์ย่อยได้ (GitHub Pages /jigsawme/ หรือโดเมนของตัวเองที่ราก)
  base: './',
  plugins: [
    react(),
    cspMeta(mode === 'staging'),
    VitePWA({
      // prompt: ไม่รีโหลดเองกลางการใช้งาน (หมอนัทเจอหน้าจอหายเองตอนอัปเดต 2026-12-16) ดู src/lib/appUpdate.ts
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        name: mode === 'staging' ? 'Jigsawdays Staging' : 'Jigsawdays',
        short_name: mode === 'staging' ? 'Jigsawdays Test' : 'Jigsawdays',
        description: 'บันทึกนิสัยทีละชิ้น ต่อเป็นจิ๊กซอว์ของตัวเอง — by Sappaya',
        lang: 'th',
        theme_color: '#666333',
        background_color: '#EAF6F6',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // ฟอนต์ถูก bundle เป็นไฟล์ woff2 ในแอป จึงถูก precache ไว้ใช้ offline
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        // หน้า "มีอะไรใหม่ในแอป" โหลดเฉพาะตอนเปิดจาก FAQ ไม่ดาวน์โหลดล่วงหน้า (หมอนัท 2026-12-24: จะได้ไม่หนัก)
        // logo-horizontal.png ใช้แค่ใน README ของ repo แอปไม่ได้ใช้แล้ว (หัวแอปใช้ logo-icon + logo-wordmark) จึงไม่ต้องโหลดเก็บไว้
        globIgnores: ['**/changelog.html', '**/404.html', '**/logo-horizontal.png'],
        // Cloudflare Pages ส่ง /index.html ต่อไป / และเบราว์เซอร์ไม่รับหน้าเว็บที่ service worker ได้มาจากการส่งต่อ (ERR_FAILED)
        // จึงเก็บและเปิดหน้าแอปด้วยที่อยู่ ./ ตรง ๆ (หมอนัทเจอ 2026-12-31: โหลดแอปรุ่นล่าสุดตอนเปิดไว้หลายแท็บ แล้วรีเฟรชไม่ได้)
        navigateFallback: './',
        manifestTransforms: [
          (entries) => ({
            manifest: entries.map((e) => (e.url === 'index.html' ? { ...e, url: './' } : e)),
            warnings: [],
          }),
        ],
        // หน้าที่ไม่ได้ precache ต้องไม่ให้ service worker ส่งหน้าแอป (index.html) แทน — ไม่งั้นกดลิงก์แล้วเด้งเข้าหน้าแรก (หมอนัทเจอ 2026-12-24)
        // Cloudflare Pages ส่ง /changelog.html ต่อไป /changelog จึงต้องกันทั้งสองแบบ
        navigateFallbackDenylist: [/\/changelog(?:\.html)?(?:\?|$)/],
      },
    }),
  ],
  test: {
    environment: 'node',
  },
}));
