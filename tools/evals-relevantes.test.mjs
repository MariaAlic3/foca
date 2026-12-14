import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { arquivosQueExigemEvals } from './evals-relevantes.mjs';

describe('evals só quando o PR mexe nos agentes', () => {
  it('CI-08: PR só de front, docs, specs ou ferramentas não precisa dos evals', () => {
    assert.deepEqual(
      arquivosQueExigemEvals([
        'apps/web/src/App.tsx',
        'apps/web/src/features/planner/components/TelaDoPlanejador.tsx',
        'docs/agentes/planejador.md',
        'specs/HOM-08-aba-planejar.md',
        'tools/secret-scan.mjs',
        'AGENTS.md',
        'package-lock.json',
        '.gitignore',
        'e2e/tests/foco.spec.ts',
        '.github/workflows/ci.yml',
        'tools/evals-relevantes.mjs',
      ]),
      [],
    );
  });

  it('CI-08: prompt, tool, loop, provedor de IA, modelo padrão e os próprios evals exigem rodar', () => {
    const exigem = [
      'apps/api/src/agent/prompts/planejador.md',
      'apps/api/src/agent/tools/propor-plano.ts',
      'apps/api/src/agent/loop.ts',
      'apps/api/src/agent/definitions/planejador.ts',
      'apps/api/src/providers/llm/gemini.ts',
      'apps/api/src/lib/config.ts',
      'apps/api/src/modules/proposals/proposals.service.ts',
      'apps/api/src/modules/summaries/summary.service.ts',
      'apps/api/prisma/schema.prisma',
      'evals/casos/planejador.ts',
      'evals/executar.test.ts',
    ];
    assert.deepEqual(arquivosQueExigemEvals(exigem), exigem);
  });

  it('CI-08: só teste dentro da área dos agentes não exige rodar, mas teste em evals/ exige', () => {
    assert.deepEqual(
      arquivosQueExigemEvals([
        'apps/api/src/agent/loop.test.ts',
        'apps/api/src/agent/tools/propor-plano.test.ts',
        'apps/api/src/modules/proposals/proposals.test.ts',
      ]),
      [],
    );
    assert.deepEqual(arquivosQueExigemEvals(['evals/executar.test.ts']), ['evals/executar.test.ts']);
  });

  it('CI-08: aceita caminho com barra invertida (Windows) e devolve só os que contam', () => {
    assert.deepEqual(arquivosQueExigemEvals(['apps\\api\\src\\agent\\loop.ts', 'README.md']), [
      'apps\\api\\src\\agent\\loop.ts',
    ]);
  });
});
