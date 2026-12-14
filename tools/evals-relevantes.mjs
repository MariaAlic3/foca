// Decide se o job `evals` do CI precisa rodar neste PR (spec CI-08). Os evals chamam o Gemini de verdade e gastam a
// cota gratuita; um PR que só mexe em front, docs ou ferramentas não muda o que eles testam.
// Uso no CI: `BASE=<sha da base> node tools/evals-relevantes.mjs` imprime os arquivos que contam e grava
// `rodar=true` ou `rodar=false` em $GITHUB_OUTPUT.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/** O que muda o resultado de um eval: agentes, tools, prompts, provedor de IA, modelo padrão, serviços que as tools usam e os próprios evals. */
const RELEVANTES = [
  /^apps\/api\/src\/agent\//,
  /^apps\/api\/src\/providers\/llm\//,
  /^apps\/api\/src\/modules\/(agent|proposals|summaries|usage|materials|tasks|focus)\//,
  /^apps\/api\/src\/lib\/config\.ts$/,
  /^apps\/api\/prisma\/schema\.prisma$/,
  /^evals\//,
];

/** Teste não muda o comportamento do modelo. */
const SO_TESTE = /\.test\.[cm]?[jt]sx?$/;

/** Dos arquivos alterados, os que obrigam a rodar os evals. (Os testes dos evals em `evals/` rodam no `npm test`.) */
export function arquivosQueExigemEvals(arquivos) {
  return arquivos.filter((a) => {
    const arquivo = a.replaceAll('\\', '/');
    return RELEVANTES.some((r) => r.test(arquivo)) && !(SO_TESTE.test(arquivo) && !arquivo.startsWith('evals/'));
  });
}

// Só roda como script (o teste importa este arquivo apenas para usar a função).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = process.env.BASE;
  let arquivos = [];
  let rodar = true; // sem base conhecida, na dúvida roda
  if (base) {
    try {
      arquivos = execFileSync('git', ['diff', '--name-only', base, 'HEAD'], { encoding: 'utf8' })
        .split('\n')
        .filter(Boolean);
      rodar = arquivosQueExigemEvals(arquivos).length > 0;
    } catch {
      rodar = true; // não conseguiu comparar: na dúvida roda
    }
  }
  const exigem = arquivosQueExigemEvals(arquivos);
  if (rodar) {
    console.log(
      exigem.length > 0
        ? `Evals necessários, o PR mexe em:\n${exigem.map((a) => `  ${a}`).join('\n')}`
        : 'Não deu para comparar com a base: os evals rodam por segurança.',
    );
  } else {
    console.log(
      `Evals pulados: nenhum dos ${String(arquivos.length)} arquivo(s) alterado(s) afeta os agentes. Poupa a cota do Gemini.`,
    );
  }
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `rodar=${String(rodar)}\n`);
}
