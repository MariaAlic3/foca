import { loadConfig } from '../apps/api/src/lib/config.js';
import { createLlmProvider } from '../apps/api/src/providers/llm/index.js';
import { criarBancoDeTeste } from '../apps/api/src/test/banco.js';
import { TODOS_OS_EVALS } from './casos/index.js';
import { executarCaso, type ResultadoDoCaso } from './executar.js';
import { comOrcamento, lerTeto } from './orcamento.js';
import { comRitmo, lerRpm } from './ritmo.js';

/**
 * Runner de evals (`npm run evals`). Usa o provedor REAL de IA (AI_PROVIDER=gemini com GEMINI_API_KEY, o padrão, ou groq com GROQ_API_KEY), um Postgres em memória e dados fixos.
 *   npm run evals                 todos
 *   npm run evals -- --only P3    só os de código P3 (aceita vários: --only P1,P3)
 * Sai com código 1 se algum eval reprovar (depois de uma nova tentativa).
 * Teto de chamadas ao modelo por rodada: EVALS_MAX_CALLS (padrão 60). Passou disso, o runner para sem chamar mais o
 * provedor, para não estourar a cota da chave do Gemini do CI (spec CI-09).
 * Ritmo das chamadas: EVALS_MAX_RPM (padrão 10 pedidos por minuto). O runner espera o intervalo mínimo entre uma chamada e
 * outra, para não levar 429 do limite por minuto do plano gratuito (spec CI-10). Não repete chamada em 429. A espera conta
 * no tempo total do agente (AGENT_TIMEOUT_MS) e no do resumo (SUMMARY_TIMEOUT_MS), não no AI_CALL_TIMEOUT_MS.
 */
function lerOnly(argumentos: string[]): string[] | undefined {
  const i = argumentos.indexOf('--only');
  const valor = i >= 0 ? argumentos[i + 1] : argumentos.find((a) => a.startsWith('--only='))?.slice('--only='.length);
  return valor ? valor.split(',').map((c) => c.trim().toUpperCase()) : undefined;
}

async function main(): Promise<number> {
  // Variável vazia vale como não definida: o CI entrega `${{ vars.X }}` como "" quando a variável não existe no repositório.
  const ambiente = Object.fromEntries(Object.entries(process.env).filter(([, valor]) => valor !== ''));
  // Uma execução pode esperar o limite por minuto do plano gratuito (o provedor repete depois de um 429): dá mais tempo.
  const config = loadConfig({ AGENT_TIMEOUT_MS: '240000', ...ambiente, NODE_ENV: ambiente.NODE_ENV ?? 'test' });
  if (config.AI_PROVIDER === 'fake') {
    console.error('Os evals usam o provedor real: defina AI_PROVIDER=gemini (padrão) ou groq.');
    return 1;
  }
  const chave = config.AI_PROVIDER === 'gemini' ? 'GEMINI_API_KEY' : 'GROQ_API_KEY';
  if (!config[chave]) {
    // Mensagem fixa: nada que venha do ambiente vai para o log (CodeQL).
    console.error(
      'Defina a chave do provedor de IA no .env.local ou no ambiente: GEMINI_API_KEY (padrão) ou GROQ_API_KEY.',
    );
    return 1;
  }

  const only = lerOnly(process.argv.slice(2));
  const casos = only ? TODOS_OS_EVALS.filter((c) => only.includes(c.codigo)) : TODOS_OS_EVALS;
  if (casos.length === 0) {
    console.error(
      `Nenhum eval com o código ${only?.join(', ')}. Disponíveis: ${TODOS_OS_EVALS.map((c) => c.codigo).join(', ')}.`,
    );
    return 1;
  }

  console.log(`Executando ${casos.length} caso(s) de eval\n`);
  const banco = await criarBancoDeTeste();
  const teto = lerTeto(ambiente.EVALS_MAX_CALLS);
  const rpm = lerRpm(ambiente.EVALS_MAX_RPM);
  // O teto fica por fora do ritmo: a chamada que ele recusa não espera intervalo
  const llm = comOrcamento(comRitmo(createLlmProvider(config), rpm), teto);
  const resultados: ResultadoDoCaso[] = [];
  try {
    for (const caso of casos) {
      const r = await executarCaso(caso, { prisma: banco.prisma, limpar: () => banco.limpar(), llm, config });
      resultados.push(r);
      const marca = r.ok ? 'PASS' : 'FAIL';
      const repetiu = r.tentativas > 1 ? ` (${r.tentativas} tentativas)` : '';
      console.log(`${marca}  ${r.nome}${repetiu}  [${r.duracaoMs} ms]`);
      console.log(`      tools: ${r.ferramentas}`);
      r.falhasAnteriores.forEach((motivo, i) => console.log(`      tentativa ${i + 1} falhou: ${motivo}`));
      if (!r.ok) console.log(`      motivo: ${r.motivo}`);
      if (llm.estourou()) break; // sem orçamento, os próximos casos só falhariam sem chamar o modelo
    }
  } finally {
    await banco.fechar();
  }

  console.log(
    `\nChamadas ao modelo: ${String(llm.chamadasFeitas())} (teto ${String(teto)}, ritmo ${String(rpm)} por minuto).`,
  );
  if (llm.estourou()) {
    console.log(
      `Teto de chamadas atingido: a rodada parou para poupar a cota. Rode só os casos que faltam com --only ou aumente EVALS_MAX_CALLS.`,
    );
  }
  const falhas = resultados.filter((r) => !r.ok);
  const incompleta = llm.estourou();
  console.log(`\n${resultados.length - falhas.length}/${resultados.length} evals passaram.`);
  if (falhas.length > 0) console.log(`Reprovados: ${falhas.map((f) => f.nome).join('; ')}`);
  return falhas.length === 0 && !incompleta ? 0 : 1;
}

main().then(
  (codigo) => process.exit(codigo),
  (erro: unknown) => {
    console.error(erro);
    process.exit(1);
  },
);
