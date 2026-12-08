import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const variant = process.env.VARIANT ?? 'reference';
const variantDir = variant === 'reference' ? './reference' : `./responses/${variant}`;
const abs = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@/lib': abs('./app/lib'),
      // Tests import the hook under evaluation from '@variant/...'.
      '@variant': abs(variantDir),
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
