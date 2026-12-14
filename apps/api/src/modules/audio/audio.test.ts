import type { Express } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakeTtsProvider } from '../../providers/tts/index.js';
import { criarBancoDeTeste, type BancoDeTeste } from '../../test/banco.js';
import { testarIsolamentoEntreUsuarios } from '../../test/autorizacao.js';
import { buildTestApp, como, request } from '../../test/helpers.js';

let banco: BancoDeTeste;
let tts: FakeTtsProvider;
let app: Express;

beforeAll(async () => {
  banco = await criarBancoDeTeste();
}, 60_000);
afterAll(async () => {
  await banco.fechar();
});
beforeEach(async () => {
  await banco.limpar();
  tts = new FakeTtsProvider();
  app = buildTestApp({}, banco.prisma, { tts }).app;
});

/** Semeia um AudioScript direto no banco, como a tool preparar_audio fará. */
async function preparar(
  userId: string,
  textoFinal = 'A derivada mede a variação.',
  estilo: 'calmo' | 'animado' = 'calmo',
) {
  return banco.prisma.audioScript.create({
    data: { userId, origemTipo: 'texto', textoFinal, estilo, caracteres: textoFinal.length },
  });
}

/** Supertest lê audio/wav como binário. */
function comoBinario<T extends request.Test>(req: T): T {
  return req.buffer(true).parse((res, fim) => {
    const partes: Buffer[] = [];
    res.on('data', (parte: Buffer) => partes.push(parte));
    res.on('end', () => {
      fim(null, Buffer.concat(partes));
    });
  });
}

describe('GET /audio/:id/wav', () => {
  it('AV-02: gera o WAV sob demanda com o texto e o estilo do áudio preparado, sem guardar', async () => {
    const audio = await preparar('u1', 'Leia isto com energia.', 'animado');

    const res = await comoBinario(como(app, 'u1').get(`/api/v1/audio/${audio.id}/wav`));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('audio/wav');
    expect(res.headers['cache-control']).toBe('no-store');
    expect((res.body as Buffer).toString('ascii', 0, 4)).toBe('RIFF');
    expect(tts.chamadas).toEqual([{ texto: 'Leia isto com energia.', estilo: 'animado' }]);
    // Nada novo no banco: o WAV não é guardado.
    expect(await banco.prisma.audioScript.count()).toBe(1);
  });

  it('AV-03 e VNT-04: TTS fora do ar ou sem cota responde 503 AI_UNAVAILABLE, sem detalhes internos', async () => {
    const audio = await preparar('u1');
    tts.falhar = true;

    const res = await como(app, 'u1').get(`/api/v1/audio/${audio.id}/wav`);

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      error: { code: 'AI_UNAVAILABLE', message: 'A IA está indisponível no momento. Tente novamente em instantes.' },
    });
  });

  it('VNT-04: Gemini sem chave (o padrão sem GEMINI_API_KEY) responde 503', async () => {
    const semChave = buildTestApp({ TTS_PROVIDER: 'gemini' }, banco.prisma).app;
    const audio = await preparar('u1');

    const res = await como(semChave, 'u1').get(`/api/v1/audio/${audio.id}/wav`);

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_UNAVAILABLE');
  });

  it('AV-05: áudio de outra pessoa responde 404 igual a um id inexistente, sem chamar o TTS', async () => {
    const audio = await preparar('u1');

    const cruzado = await como(app, 'u2').get(`/api/v1/audio/${audio.id}/wav`);
    const inexistente = await como(app, 'u2').get('/api/v1/audio/00000000-0000-4000-8000-000000000000/wav');

    expect(cruzado.status).toBe(404);
    expect(cruzado.body).toEqual(inexistente.body);
    expect(cruzado.body.error.code).toBe('NOT_FOUND');
    expect(tts.chamadas).toHaveLength(0);
  });

  it('VNT-01: sem sessão responde 401 sem chamar o TTS', async () => {
    const audio = await preparar('u1');

    const res = await request(app).get(`/api/v1/audio/${audio.id}/wav`);

    expect(res.status).toBe(401);
    expect(tts.chamadas).toHaveLength(0);
  });

  it('VNT-02: id que não é UUID responde 400 sem chamar o TTS', async () => {
    const res = await como(app, 'u1').get('/api/v1/audio/nao-e-uuid/wav');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(tts.chamadas).toHaveLength(0);
  });

  it('AV-04: acima do limite diário de caracteres responde 429 sem chamar o TTS, e o limite é por pessoa', async () => {
    app = buildTestApp({ TTS_DAILY_CHARS: '40' }, banco.prisma, { tts }).app;
    const a = await preparar('u1', 'x'.repeat(30)); // 30 de 40
    const b = await preparar('u1', 'y'.repeat(30)); // 60 de 40: passa do limite

    expect((await comoBinario(como(app, 'u1').get(`/api/v1/audio/${a.id}/wav`))).status).toBe(200);
    const segunda = await como(app, 'u1').get(`/api/v1/audio/${b.id}/wav`);

    expect(segunda.status).toBe(429);
    expect(segunda.body.error.code).toBe('DAILY_LIMIT_REACHED');
    expect(tts.chamadas).toHaveLength(1);
    const outra = await preparar('u2', 'z'.repeat(30));
    expect((await comoBinario(como(app, 'u2').get(`/api/v1/audio/${outra.id}/wav`))).status).toBe(200);
  });

  it('AV-04: TTS_DAILY_CHARS=0 desliga a voz natural com 429', async () => {
    app = buildTestApp({ TTS_DAILY_CHARS: '0' }, banco.prisma, { tts }).app;
    const audio = await preparar('u1');

    const res = await como(app, 'u1').get(`/api/v1/audio/${audio.id}/wav`);

    expect(res.status).toBe(429);
    expect(tts.chamadas).toHaveLength(0);
  });

  it('AV-04: se o TTS falhar, os caracteres são devolvidos e o áudio pode ser tentado de novo', async () => {
    app = buildTestApp({ TTS_DAILY_CHARS: '40' }, banco.prisma, { tts }).app;
    const audio = await preparar('u1', 'x'.repeat(30));
    tts.falhar = true;

    expect((await como(app, 'u1').get(`/api/v1/audio/${audio.id}/wav`)).status).toBe(503);
    tts.falhar = false;
    const outra = await comoBinario(como(app, 'u1').get(`/api/v1/audio/${audio.id}/wav`));

    expect(outra.status).toBe(200); // sem o estorno, 30 + 30 passaria de 40
  });

  it('VNT-01: a rota aparece no OpenAPI como privada', async () => {
    const res = await request(app).get('/api/v1/openapi.json');

    const rota = res.body.paths['/audio/{id}/wav'].get;
    expect(rota.responses['200'].content['audio/wav']).toBeDefined();
    expect(rota.responses['401']).toBeDefined();
    expect(rota.responses['404']).toBeDefined();
    expect(rota.responses['429']).toBeDefined();
    expect(rota.responses['503']).toBeDefined();
  });
});

testarIsolamentoEntreUsuarios({
  id: 'AV-05',
  recurso: 'áudio',
  // Não há rota de criação (só a tool preparar_audio cria): semeia no banco como a dona (u1).
  criar: async () => {
    const audio = await preparar('u1');
    return { status: 201, body: { id: audio.id } };
  },
  caminhoDoRecurso: (id) => `/api/v1/audio/${id}/wav`,
  get app() {
    return app;
  },
});
