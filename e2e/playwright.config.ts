import { defineConfig, devices } from '@playwright/test';
import { LIMITE_DO_PLANEJADOR, PORTA_API, PORTA_WEB, URL_API, URL_WEB, urlDoBancoDeTeste } from './support/ambiente';

// Falha aqui, antes de subir qualquer servidor, se o banco de teste não estiver definido ou for perigoso.
const bancoDeTeste = urlDoBancoDeTeste();

/**
 * e2e com a pilha real (web + API + Postgres) e todos os provedores de IA, voz e transcrição no fake,
 * então são determinísticos e não gastam cota (docs/seguranca-e-qualidade.md).
 * Os e2e do front com o mock da API continuam em apps/web/e2e (porta 5174).
 */
export default defineConfig({
  testDir: './tests',
  // O primeiro acesso ao Vite (frio) e o hash de senha podem passar dos 30 s padrão em máquina ou CI carregados.
  timeout: 60_000,
  // Contas são únicas por teste, então os testes não dividem estado e podem rodar em paralelo.
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './support/global-setup.ts',
  globalTeardown: './support/global-teardown.ts',
  use: {
    baseURL: URL_WEB,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Aplica as migrations no banco de teste e sobe a API sem o modo de teste (NODE_ENV=development):
      // o bypass x-test-user-id não existe aqui, a sessão é a real (Better Auth).
      command: 'npm run db:migrate:deploy && npm exec -w apps/api -- tsx src/server.ts',
      cwd: '..',
      url: `${URL_API}/api/v1/health`,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        NODE_ENV: 'development',
        PORT: String(PORTA_API),
        LOG_LEVEL: 'warn',
        DATABASE_URL: bancoDeTeste,
        DATABASE_URL_UNPOOLED: bancoDeTeste,
        // O cookie de sessão fica no domínio do front (o Vite repassa /api), como em produção.
        BETTER_AUTH_URL: URL_WEB,
        WEB_ORIGIN: URL_WEB,
        BETTER_AUTH_SECRET: 'segredo-so-para-e2e-nunca-use-em-producao',
        AI_PROVIDER: 'fake',
        STT_PROVIDER: 'fake',
        TTS_PROVIDER: 'fake',
        // Limite diário baixo para o e2e do Planejador chegar nele sem esbarrar nos 10 por minuto das rotas de IA.
        // Cada teste usa uma conta nova, então os outros testes (1 ou 2 execuções) não são afetados.
        PLANNER_DAILY_LIMIT: String(LIMITE_DO_PLANEJADOR),
        // Cada teste cria uma conta: o limite contra força bruta (ANI-07) não pode barrar a suíte.
        AUTH_RATE_LIMIT_MAX: '100000',
        API_RATE_LIMIT_MAX: '100000',
      },
    },
    {
      command: `npm run dev -w apps/web -- --port ${PORTA_WEB} --strictPort`,
      cwd: '..',
      url: URL_WEB,
      timeout: 120_000,
      reuseExistingServer: false,
      env: {
        VITE_USAR_MOCK: 'false',
        API_PROXY_TARGET: URL_API,
      },
    },
  ],
});
