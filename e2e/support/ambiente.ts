/**
 * Ambiente dos e2e (ANI-08): portas, prefixo dos dados de teste e a trava do banco.
 * Os e2e apagam dados, então nunca usam a DATABASE_URL do dia a dia: só a E2E_DATABASE_URL.
 */

export const PORTA_API = 3100;
export const PORTA_WEB = 5175;
export const URL_WEB = `http://localhost:${PORTA_WEB}`;
export const URL_API = `http://localhost:${PORTA_API}`;

/** PLANNER_DAILY_LIMIT da API dos e2e: baixo de propósito, para o teste do limite diário (AGE-13) chegar nele. */
export const LIMITE_DO_PLANEJADOR = 3;

/** Toda conta criada pelos e2e usa este formato de e-mail; é só ele que a limpeza apaga. */
export const PREFIXO_EMAIL = 'e2e-';
export const DOMINIO_EMAIL = '@exemplo.test';
export const PADRAO_SQL_EMAIL = `${PREFIXO_EMAIL}%${DOMINIO_EMAIL}`;

const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Devolve a URL do banco de teste ou lança um erro explicando o que fazer.
 * Só aceita banco local ou banco cujo nome contém "test" ou "e2e". Outro banco (ex.: a branch do Neon
 * de desenvolvimento) só com E2E_BANCO_REMOTO_CONFIRMADO=sim, por quem sabe o que está fazendo.
 */
export function urlDoBancoDeTeste(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.E2E_DATABASE_URL;
  if (!url) {
    throw new Error(
      [
        'Defina E2E_DATABASE_URL com um banco só para os testes e2e (eles apagam dados).',
        'Local com Docker: docker run --name estudos-pg-e2e -e POSTGRES_PASSWORD=postgres -p 5433:5432 -d postgres:17',
        'e E2E_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/estudos_e2e (crie o banco estudos_e2e).',
        'Nunca aponte para a branch production do Neon.',
      ].join('\n'),
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('E2E_DATABASE_URL não é uma URL válida (o valor não é impresso por segurança).');
  }

  const nomeDoBanco = parsed.pathname.replace(/^\//, '');
  const seguro = HOSTS_LOCAIS.has(parsed.hostname) || /(test|e2e)/i.test(nomeDoBanco);
  if (!seguro && env.E2E_BANCO_REMOTO_CONFIRMADO !== 'sim') {
    throw new Error(
      [
        `E2E_DATABASE_URL aponta para um banco remoto (${parsed.hostname}) cujo nome não contém "test" nem "e2e".`,
        'Os e2e criam e apagam contas com e-mail e2e-*@exemplo.test. Para seguir mesmo assim, use um banco de teste',
        'dedicado e defina E2E_BANCO_REMOTO_CONFIRMADO=sim.',
      ].join('\n'),
    );
  }

  // Banco remoto igual ao de desenvolvimento (Neon): quase certamente engano. Local pode coincidir (o CI usa um só).
  const usadaNoDiaADia = [env.DATABASE_URL, env.DATABASE_URL_UNPOOLED].filter(Boolean);
  if (!HOSTS_LOCAIS.has(parsed.hostname) && usadaNoDiaADia.includes(url) && env.E2E_BANCO_REMOTO_CONFIRMADO !== 'sim') {
    throw new Error('E2E_DATABASE_URL é igual à DATABASE_URL do ambiente: use um banco separado para os e2e.');
  }

  return url;
}
