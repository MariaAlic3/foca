import type { Eval } from '../tipos.js';
import { evalsDeConteudos } from './conteudos.js';
import { evalsDoPlanejador } from './planejador.js';

/** Todos os evals. Cada agente tem a sua lista em `casos/` e o seu executor em `executar.ts` (docs/agentes/evals.md). */
export const TODOS_OS_EVALS: Eval[] = [...evalsDoPlanejador, ...evalsDeConteudos];
