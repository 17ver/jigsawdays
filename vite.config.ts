/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // ใช้ path แบบ relative เพื่อให้ deploy ใต้โฟลเดอร์ย่อยได้ (GitHub Pages /jigsawme/ หรือโดเมนของตัวเองที่ราก)
  base: './',
  plugins: [
    react(),
    VitePWA({
      // prompt: ไม่รีโหลดเองกลางการใช้งาน (หมอนัทเจอหน้าจอหายเองตอนอัปเดต 2026-12-16) ดู src/lib/appUpdate.ts
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'logo-horizontal.png'],
      manifest: {
        name: 'Jigsawdays',
        short_name: 'Jigsawdays',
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
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  test: {
    environment: 'node',
  },
});
