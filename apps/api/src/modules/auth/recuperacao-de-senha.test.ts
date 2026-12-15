import type { Express } from 'express';
import { describe, expect, it } from 'vitest';
import { buildAuthTestApp, request } from '../../test/helpers.js';

const ORIGEM = 'http://localhost:5173';
const AUTH = '/api/v1/auth';
const SENHA = 'senha-segura-123';
const NOVA_SENHA = 'outra-senha-456';

async function cadastrar(app: Express, email: string) {
  const res = await request(app)
    .post(`${AUTH}/sign-up/email`)
    .set('Origin', ORIGEM)
    .send({ name: 'Pessoa Teste', email, password: SENHA });
  const cookie = (res.headers['set-cookie'] as unknown as string[] | undefined)?.map((c) => c.split(';')[0]).join('; ');
  return { cookie: cookie ?? '' };
}

function pedirRedefinicao(app: Express, email: string, redirectTo = `${ORIGEM}/`) {
  return request(app).post(`${AUTH}/request-password-reset`).set('Origin', ORIGEM).send({ email, redirectTo });
}

function redefinir(app: Express, token: string, newPassword: string) {
  return request(app).post(`${AUTH}/reset-password`).set('Origin', ORIGEM).send({ token, newPassword });
}

function entrar(app: Express, email: string, password: string) {
  return request(app).post(`${AUTH}/sign-in/email`).set('Origin', ORIGEM).send({ email, password });
}

/** O link do e-mail termina em `/reset-password/<token>?callbackURL=...`. */
function tokenDoEmail(texto: string): string {
  const token = /reset-password\/([^?\s]+)/.exec(texto)?.[1];
  if (!token) throw new Error('O e-mail não tem o link de redefinição.');
  return token;
}

describe('recuperação de senha', () => {
  it('SES-08: pedir a redefinição de uma conta existente envia o link por e-mail à própria pessoa', async () => {
    const { app, email } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');

    const res = await pedirRedefinicao(app, 'ana@example.com');

    expect(res.status).toBe(200);
    expect(email.enviados).toHaveLength(1);
    const enviado = email.enviados[0];
    expect(enviado?.to).toBe('ana@example.com');
    expect(enviado?.text).toContain('/reset-password/');
    expect(enviado?.text).toContain(encodeURIComponent(`${ORIGEM}/`));
  });

  it('SES-09: para um e-mail sem conta a resposta é a mesma e nenhum e-mail sai (não revela quem tem conta)', async () => {
    const { app, email } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');

    const existente = await pedirRedefinicao(app, 'ana@example.com');
    const inexistente = await pedirRedefinicao(app, 'ninguem@example.com');

    expect(inexistente.status).toBe(existente.status);
    expect(inexistente.body).toEqual(existente.body);
    expect(email.enviados.map((e) => e.to)).toEqual(['ana@example.com']);
  });

  it('SES-10: com o token do e-mail a pessoa define a nova senha, entra com ela e a antiga deixa de valer', async () => {
    const { app, email } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');
    await pedirRedefinicao(app, 'ana@example.com');
    const token = tokenDoEmail(email.enviados[0]?.text ?? '');

    const res = await redefinir(app, token, NOVA_SENHA);

    expect(res.status).toBe(200);
    expect((await entrar(app, 'ana@example.com', NOVA_SENHA)).status).toBe(200);
    expect((await entrar(app, 'ana@example.com', SENHA)).status).toBe(401);
  });

  it('SES-11: o link vale uma vez só', async () => {
    const { app, email } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');
    await pedirRedefinicao(app, 'ana@example.com');
    const token = tokenDoEmail(email.enviados[0]?.text ?? '');
    await redefinir(app, token, NOVA_SENHA);

    const segunda = await redefinir(app, token, 'mais-uma-senha-789');

    expect(segunda.status).toBe(400);
    expect((await entrar(app, 'ana@example.com', NOVA_SENHA)).status).toBe(200);
  });

  it('SES-12: token inválido ou senha com menos de 8 caracteres são recusados e a senha não muda', async () => {
    const { app, email } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');
    await pedirRedefinicao(app, 'ana@example.com');
    const token = tokenDoEmail(email.enviados[0]?.text ?? '');

    expect((await redefinir(app, 'token-que-nao-existe', NOVA_SENHA)).status).toBe(400);
    expect((await redefinir(app, token, 'curta')).status).toBe(400);

    expect((await entrar(app, 'ana@example.com', SENHA)).status).toBe(200);
  });

  it('SES-13: redefinir a senha encerra as sessões que já estavam abertas', async () => {
    const { app, email } = buildAuthTestApp();
    const { cookie } = await cadastrar(app, 'ana@example.com');
    const antes = await request(app).get(`${AUTH}/get-session`).set('Cookie', cookie);
    expect(antes.body?.user?.email).toBe('ana@example.com');
    await pedirRedefinicao(app, 'ana@example.com');
    await redefinir(app, tokenDoEmail(email.enviados[0]?.text ?? ''), NOVA_SENHA);

    const depois = await request(app).get(`${AUTH}/get-session`).set('Cookie', cookie);

    expect(depois.body).toBeNull();
  });

  it('SES-14: o endereço para onde o link volta precisa ser do próprio front (WEB_ORIGIN)', async () => {
    const { app, email } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');

    const res = await pedirRedefinicao(app, 'ana@example.com', 'https://site-malicioso.example/captura');

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(email.enviados).toHaveLength(0);
  });

  it('SES-15: quem pede a redefinição não ganha sessão', async () => {
    const { app } = buildAuthTestApp();
    await cadastrar(app, 'ana@example.com');

    const res = await pedirRedefinicao(app, 'ana@example.com');

    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
