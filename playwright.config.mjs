import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
import { chromiumArgs } from './tests/e2e/chromium-options.mjs'

const systemChromium = process.env.PLAYWRIGHT_CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: 'test-results/emulator',
  testIgnore: ['**/{shop,bugun,elmas,cat-wardrobe,partner-streak,game-models,godot-offline,godot-renderer,room-transition,room-glide,viewport-insets,surpriz,themes,muzik,startup-loading,mesajlasma,live-games}.spec.mjs'],
  // Shards use separate runners, while each runner keeps a single browser worker.
  fullyParallel: process.env.PLAYWRIGHT_FULLY_PARALLEL === 'true',
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: process.env.CI ? 90_000 : 45_000,
  expect: { timeout: 8_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['github']] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: systemChromium, args: chromiumArgs() },
  },
  webServer: {
    command: './node_modules/.bin/vite build --outDir .playwright-dist && ./node_modules/.bin/vite preview --outDir .playwright-dist --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_FIREBASE_API_KEY: 'demo-api-key',
      VITE_FIREBASE_DATABASE_URL: 'https://bizim-kedimiz-default-rtdb.europe-west1.firebasedatabase.app',
      VITE_FIREBASE_PROJECT_ID: 'bizim-kedimiz',
      VITE_FIREBASE_APP_ID: '1:28724468949:web:test',
      VITE_USE_FIREBASE_EMULATORS: 'true',
      VITE_BACKEND_ENABLED: 'true',
      VITE_AUTH_EMULATOR_PORT: process.env.FIREBASE_AUTH_EMULATOR_HOST?.split(':').pop() || '9099',
      VITE_DATABASE_EMULATOR_PORT: process.env.FIREBASE_DATABASE_EMULATOR_HOST?.split(':').pop() || '9000',
      VITE_FUNCTIONS_EMULATOR_PORT: process.env.FUNCTIONS_EMULATOR_HOST?.split(':').pop() || '5001'
    }
  }
})
