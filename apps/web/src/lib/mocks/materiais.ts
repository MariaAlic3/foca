import { http, HttpResponse, type HttpHandler } from 'msw';
import { z } from 'zod';
import { materialSchema, resumoSchema, type Material, type Resumo } from '@/features/materials/types/material';
import { idDaPessoaNaSessao } from './auth';

/**
 * Mock das rotas de materiais e resumos (MAR-01 e MAR-06), no contrato de specs/MAR-06-botao-resumir.md (seção 4).
 * Guarda no localStorage, separado pela pessoa da sessão do mock. Sem dados gravados, a pessoa começa com dois
 * materiais de exemplo, para a tela ter o que resumir no desenvolvimento.
 *
 * Gatilhos pelo título do material, para exercitar os erros do `POST /summaries`:
 *  - "limite": 429 DAILY_LIMIT_REACHED; "muitas": 429 RATE_LIMITED; "fora": 503 AI_UNAVAILABLE.
 */
const BASE = '*/api/v1';

export interface DadosDeMateriaisDoMock {
  materiais: Material[];
  /** Do mais recente ao mais antigo, como a API. */
  resumos: Resumo[];
}

const dadosSchema = z.object({ materiais: z.array(materialSchema), resumos: z.array(resumoSchema) });

const MATERIAIS_DE_EXEMPLO: Material[] = [
  {
    id: 'material-exemplo-1',
    tipo: 'texto',
    titulo: 'Normalização em bancos de dados',
    subjectId: null,
    criadoEm: '2026-12-10T15:00:00.000Z',
  },
  {
    id: 'material-exemplo-2',
    tipo: 'audio',
    titulo: 'Aula de redes de computadores',
    subjectId: null,
    criadoEm: '2026-12-09T13:30:00.000Z',
  },
];

function chaveDaPessoa(idPessoa: string): string {
  return `foca-mock-materiais:${idPessoa}`;
}

export function lerMateriaisDoMock(idPessoa: string): DadosDeMateriaisDoMock {
  const bruto = localStorage.getItem(chaveDaPessoa(idPessoa));
  if (!bruto) return { materiais: MATERIAIS_DE_EXEMPLO, resumos: [] };
  try {
    return dadosSchema.parse(JSON.parse(bruto));
  } catch {
    // Mock só de desenvolvimento: dado corrompido vira "sem dados".
    return { materiais: [], resumos: [] };
  }
}

/** Grava materiais e resumos de uma pessoa. Usado pelo próprio mock e pelos testes. */
export function salvarMateriaisDoMock(idPessoa: string, dados: DadosDeMateriaisDoMock): void {
  localStorage.setItem(chaveDaPessoa(idPessoa), JSON.stringify(dados));
}

function erro(status: number, code: string, message: string) {
  return HttpResponse.json({ error: { code, message } }, { status });
}

const semSessao = () => erro(401, 'UNAUTHORIZED', 'Sua sessão expirou. Entre de novo.');

const corpoDoPostSchema = z.object({ materialId: z.string(), tamanho: z.enum(['curto', 'medio']).default('medio') });

export function resumoDe(material: Material, tamanho: 'curto' | 'medio', agora: Date, id: string): Resumo {
  const base = `Resumo do material "${material.titulo}".`;
  return {
    id,
    materialId: material.id,
    titulo: `Resumo: ${material.titulo}`,
    resumo: tamanho === 'curto' ? base : `${base} Versão média, com mais contexto sobre os principais conceitos.`,
    pontosChave: ['Primeiro ponto-chave', 'Segundo ponto-chave', 'Terceiro ponto-chave'],
    perguntasRevisao: ['Qual é a ideia central?', 'Como aplicar na prática?'],
    criadoEm: agora.toISOString(),
  };
}

const corpoDoTextoSchema = z.object({
  titulo: z.string().trim().min(1).max(200),
  texto: z.string().trim().min(1).max(20_000),
});

/** MAT-04 e MAT-02: recebe o arquivo, não o guarda e cria só o material. Título vazio usa o nome do arquivo. */
function handlerDeArquivo(tipo: 'audio' | 'pdf'): HttpHandler {
  return http.post(`${BASE}/materials/${tipo}`, async ({ request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const formulario = await request.formData().catch(() => undefined);
    const arquivo = formulario?.get('arquivo');
    if (!(arquivo instanceof File)) return erro(400, 'VALIDATION_ERROR', 'Dados inválidos: arquivo.');

    const tituloInformado = formulario?.get('titulo');
    const titulo =
      typeof tituloInformado === 'string' && tituloInformado.trim()
        ? tituloInformado.trim()
        : arquivo.name.replace(/\.[^.]+$/, '');
    const dados = lerMateriaisDoMock(idPessoa);
    const material: Material = {
      id: `material-${String(Date.now())}`,
      tipo,
      titulo,
      subjectId: null,
      criadoEm: new Date().toISOString(),
    };
    salvarMateriaisDoMock(idPessoa, { ...dados, materiais: [material, ...dados.materiais] });
    return HttpResponse.json({ ...material, caracteres: 1200 }, { status: 201 });
  });
}

export const handlersDeMateriais: HttpHandler[] = [
  // MMT-05: 204 e some o material com os resumos dele; id desconhecido é 404, como a API.
  http.delete(`${BASE}/materials/:id`, ({ params }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();
    const dados = lerMateriaisDoMock(idPessoa);
    if (!dados.materiais.some((m) => m.id === params.id)) {
      return erro(404, 'NOT_FOUND', 'Material não encontrado.');
    }
    salvarMateriaisDoMock(idPessoa, {
      materiais: dados.materiais.filter((m) => m.id !== params.id),
      resumos: dados.resumos.filter((r) => r.materialId !== params.id),
    });
    return new HttpResponse(null, { status: 204 });
  }),

  handlerDeArquivo('audio'),
  handlerDeArquivo('pdf'),
  // MAT-01: salva só o material (o mock não guarda o texto). Resposta 201 com `caracteres`, como a API.
  http.post(`${BASE}/materials/text`, async ({ request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const corpo = corpoDoTextoSchema.safeParse(await request.json().catch(() => undefined));
    if (!corpo.success) return erro(400, 'VALIDATION_ERROR', 'Dados inválidos: titulo, texto.');

    const dados = lerMateriaisDoMock(idPessoa);
    const material: Material = {
      id: `material-${String(Date.now())}`,
      tipo: 'texto',
      titulo: corpo.data.titulo,
      subjectId: null,
      criadoEm: new Date().toISOString(),
    };
    salvarMateriaisDoMock(idPessoa, { ...dados, materiais: [material, ...dados.materiais] });
    return HttpResponse.json({ ...material, caracteres: corpo.data.texto.length }, { status: 201 });
  }),

  http.get(`${BASE}/materials`, () => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();
    const { materiais } = lerMateriaisDoMock(idPessoa);
    return HttpResponse.json([...materiais].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
  }),

  // Lista sem o conteúdo, do mais recente ao mais antigo (RSF-07: uma única chamada para todos os materiais).
  http.get(`${BASE}/summaries`, ({ request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();
    const materialId = new URL(request.url).searchParams.get('materialId');
    const { resumos } = lerMateriaisDoMock(idPessoa);
    return HttpResponse.json(
      resumos
        .filter((r) => !materialId || r.materialId === materialId)
        .map(({ id, materialId: dono, titulo, criadoEm }) => ({ id, materialId: dono, titulo, criadoEm })),
    );
  }),

  http.get(`${BASE}/summaries/:id`, ({ params }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();
    const resumo = lerMateriaisDoMock(idPessoa).resumos.find((r) => r.id === params.id);
    return resumo ? HttpResponse.json(resumo) : erro(404, 'NOT_FOUND', 'Resumo não encontrado.');
  }),

  http.post(`${BASE}/summaries`, async ({ request }) => {
    const idPessoa = idDaPessoaNaSessao();
    if (!idPessoa) return semSessao();

    const corpo = corpoDoPostSchema.safeParse(await request.json().catch(() => undefined));
    if (!corpo.success) return erro(400, 'VALIDATION_ERROR', 'Dados inválidos: materialId.');

    const dados = lerMateriaisDoMock(idPessoa);
    const material = dados.materiais.find((m) => m.id === corpo.data.materialId);
    if (!material) return erro(404, 'NOT_FOUND', 'Material não encontrado.');

    const titulo = material.titulo.toLowerCase();
    if (titulo.includes('limite')) {
      return erro(
        429,
        'DAILY_LIMIT_REACHED',
        'Você atingiu o limite diário de resumos. Ele reinicia em 14/12/2026 às 00:00 (horário de Brasília).',
      );
    }
    if (titulo.includes('muitas')) {
      return erro(429, 'RATE_LIMITED', 'Muitas requisições. Aguarde um pouco e tente de novo.');
    }
    if (titulo.includes('fora')) {
      return erro(503, 'AI_UNAVAILABLE', 'A IA está indisponível no momento. Tente novamente em instantes.');
    }

    const resumo = resumoDe(material, corpo.data.tamanho, new Date(), `resumo-${String(Date.now())}`);
    salvarMateriaisDoMock(idPessoa, { ...dados, resumos: [resumo, ...dados.resumos] });
    return HttpResponse.json(resumo, { status: 201 });
  }),
];
