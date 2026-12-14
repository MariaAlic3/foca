import type { HttpHandler } from 'msw';
import { handlersDeAudio } from './audio';
import { handlersDeAuth } from './auth';
import { handlersDeConteudos } from './conteudos';
import { handlersDeFoco } from './foco';
import { handlersDeMateriais } from './materiais';
import { handlersDoPlanejador } from './planejador';
import { handlersDeTarefas } from './tarefas';

/**
 * Respostas simuladas da API para rodar o front sem o back.
 * Cada tela que consome um endpoint acrescenta o handler dele aqui, com o mesmo formato
 * do contrato em specs/ (inclusive o erro padrão { error: { code, message } }).
 */
export const handlers: HttpHandler[] = [
  // TODO(ANI-05): remover quando a autenticação real (Better Auth na API) entrar.
  ...handlersDeAuth,
  // TODO(GRA-03): remover quando a API de matérias e tarefas entrar.
  ...handlersDeTarefas,
  // GRA-06: sai junto com handlersDeAuth, quando os e2e do front usarem a API real.
  ...handlersDeFoco,
  // GRA-09: idem.
  ...handlersDeAudio,
  // MAR-06: materiais e resumos (botão Resumir). Sai quando os e2e do front usarem a API real.
  ...handlersDeMateriais,
  // HOM-08: aba Planejar. Sai quando os e2e do front usarem a API real.
  ...handlersDoPlanejador,
  // MAR-09: aba Conteúdos. Sai quando os e2e do front usarem a API real.
  ...handlersDeConteudos,
];
