// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// 完全な静的ビルド（Cloudflare Pages 無料枠にそのまま載せる）。SSRは使わない。
export default defineConfig({
  output: 'static',
  site: 'https://example.pages.dev',
  integrations: [react()],
  vite: {
    ssr: {
      // three 系はクライアント専用アイランドでのみ使用する
      noExternal: ['three', '@react-three/fiber', '@react-three/drei'],
    },
  },
});
