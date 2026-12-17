import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit-Tests für "Mit KI bewerben" (npm test). Läuft ohne Server und ohne Netz.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
