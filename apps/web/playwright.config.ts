import { defineConfig, devices } from '@playwright/test';

// Porta própria: não reaproveita um `npm run dev` sem mock que esteja aberto.
const URL_LOCAL = 'http://localhost:5174';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: URL_LOCAL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Microfone falso (MAR-04): o Chromium entrega um sinal de teste e não abre a janela de permissão.
        permissions: ['microphone'],
        launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
      },
    },
  ],
  webServer: {
    command: 'npm run dev -- --port 5174 --strictPort',
    url: URL_LOCAL,
    // Os e2e rodam com o mock da API (inclui a sessão simulada, TODO(ANI-05)).
    env: { VITE_USAR_MOCK: 'true' },
    reuseExistingServer: false,
  },
});
