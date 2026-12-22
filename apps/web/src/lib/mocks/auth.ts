import { http, HttpResponse, type HttpHandler } from 'msw';

/**
 * TODO(ANI-05): mock de sessão do GRA-02. Imita as rotas do Better Auth (/api/v1/auth/*) com
 * contas e sessão no localStorage do navegador. Quando a autenticação real entrar, basta tirar
 * `handlersDeAuth` de handlers.ts (ou desligar VITE_USAR_MOCK): o front não muda.
 * Só para desenvolvimento. A senha nunca é guardada: o localStorage recebe só o resumo PBKDF2 dela (`resumoDaSenhaDoMock`).
 */
const CHAVE_CONTAS = 'foca-mock-contas';
const CHAVE_SESSAO = 'foca-mock-sessao';
// O curinga no início casa com qualquer origem (navegador, jsdom e Node).
const BASE = '*/api/v1/auth';
/** Token do mock: "mock-" mais o e-mail. Só existe no navegador de quem roda o mock. */
const PREFIXO_DO_TOKEN = 'mock-';

interface Conta {
  id: string;
  email: string;
  /** Resumo PBKDF2 da senha, nunca a senha. Vazio quando a conta foi criada direto pelos testes. */
  senhaHash: string;
  name: string;
}

/** Resumo PBKDF2-SHA-256 da senha (sal fixo: é um mock). Assim o localStorage nunca guarda a senha em texto puro. */
export async function resumoDaSenhaDoMock(senha: string): Promise<string> {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('foca-mock'), iterations: 10_000 },
    chave,
    256,
  );
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function lerContas(): Record<string, Conta> {
  const bruto = localStorage.getItem(CHAVE_CONTAS);
  if (!bruto) {
    return {};
  }
  try {
    return JSON.parse(bruto) as Record<string, Conta>;
  } catch {
    // Mock só de desenvolvimento: dado corrompido no localStorage vira "sem contas".
    return {};
  }
}

/** Id da pessoa com sessão no mock, para os outros handlers separarem os dados por pessoa. */
export function idDaPessoaNaSessao(): string | undefined {
  const email = localStorage.getItem(CHAVE_SESSAO);
  const conta = email ? lerContas()[email] : undefined;
  return conta?.id;
}

/** Cria a conta (se não existir) e a sessão direto no mock, sem passar pela tela. Para testes. */
export function criarSessaoNoMock(email: string): string {
  const contas = lerContas();
  const conta = contas[email] ?? {
    id: `usuario-${String(Object.keys(contas).length + 1)}`,
    email,
    senhaHash: '',
    name: email,
  };
  localStorage.setItem(CHAVE_CONTAS, JSON.stringify({ ...contas, [email]: conta }));
  localStorage.setItem(CHAVE_SESSAO, email);
  return conta.id;
}

function usuarioDe(conta: Conta) {
  const agora = new Date().toISOString();
  return {
    id: conta.id,
    email: conta.email,
    name: conta.name,
    emailVerified: false,
    image: null,
    createdAt: agora,
    updatedAt: agora,
  };
}

function sessaoDe(conta: Conta) {
  const agora = new Date();
  return {
    id: `sessao-${conta.id}`,
    userId: conta.id,
    token: `token-${conta.id}`,
    createdAt: agora.toISOString(),
    updatedAt: agora.toISOString(),
    expiresAt: new Date(agora.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}

function erro(status: number, code: string, message: string) {
  return HttpResponse.json({ code, message }, { status });
}

interface CorpoDeAcesso {
  email?: string;
  password?: string;
  name?: string;
}

export const handlersDeAuth: HttpHandler[] = [
  http.post(`${BASE}/sign-up/email`, async ({ request }) => {
    const corpo = (await request.json()) as CorpoDeAcesso;
    const email = corpo.email?.trim().toLowerCase() ?? '';
    const senha = corpo.password ?? '';
    if (!email || senha.length < 8) {
      return erro(400, 'INVALID_REQUEST', 'Invalid request');
    }
    const contas = lerContas();
    if (contas[email]) {
      return erro(422, 'USER_ALREADY_EXISTS', 'User already exists');
    }
    const conta: Conta = {
      id: `usuario-${String(Object.keys(contas).length + 1)}`,
      email,
      senhaHash: await resumoDaSenhaDoMock(senha),
      name: corpo.name ?? email,
    };
    localStorage.setItem(CHAVE_CONTAS, JSON.stringify({ ...contas, [email]: conta }));
    localStorage.setItem(CHAVE_SESSAO, email);
    return HttpResponse.json({ token: sessaoDe(conta).token, user: usuarioDe(conta) });
  }),

  http.post(`${BASE}/sign-in/email`, async ({ request }) => {
    const corpo = (await request.json()) as CorpoDeAcesso;
    const email = corpo.email?.trim().toLowerCase() ?? '';
    const conta = lerContas()[email];
    if (!conta || !conta.senhaHash || conta.senhaHash !== (await resumoDaSenhaDoMock(corpo.password ?? ''))) {
      return erro(401, 'INVALID_EMAIL_OR_PASSWORD', 'Invalid email or password');
    }
    localStorage.setItem(CHAVE_SESSAO, email);
    return HttpResponse.json({ redirect: false, token: sessaoDe(conta).token, user: usuarioDe(conta) });
  }),

  http.get(`${BASE}/get-session`, () => {
    const email = localStorage.getItem(CHAVE_SESSAO);
    const conta = email ? lerContas()[email] : undefined;
    return HttpResponse.json(conta ? { session: sessaoDe(conta), user: usuarioDe(conta) } : null);
  }),

  // Recuperação de senha: a resposta é sempre a mesma (como a API real). Sem e-mail no mock, o link vai para o console.
  http.post(`${BASE}/request-password-reset`, async ({ request }) => {
    const corpo = (await request.json()) as { email?: string };
    const email = corpo.email?.trim().toLowerCase() ?? '';
    if (lerContas()[email]) {
      console.info(
        `[mock] Link de redefinição: ${window.location.origin}/?token=${PREFIXO_DO_TOKEN}${encodeURIComponent(email)}`,
      );
    }
    return HttpResponse.json({
      status: true,
      message: 'If this email exists in our system, check your email for the reset link',
    });
  }),

  http.post(`${BASE}/reset-password`, async ({ request }) => {
    const corpo = (await request.json()) as { token?: string; newPassword?: string };
    const senha = corpo.newPassword ?? '';
    if (senha.length < 8) {
      return erro(400, 'PASSWORD_TOO_SHORT', 'Password too short');
    }
    const token = corpo.token ?? '';
    const email = token.startsWith(PREFIXO_DO_TOKEN) ? decodeURIComponent(token.slice(PREFIXO_DO_TOKEN.length)) : '';
    const contas = lerContas();
    const conta = contas[email];
    if (!conta) {
      return erro(400, 'INVALID_TOKEN', 'Invalid token');
    }
    localStorage.setItem(
      CHAVE_CONTAS,
      JSON.stringify({ ...contas, [email]: { ...conta, senhaHash: await resumoDaSenhaDoMock(senha) } }),
    );
    // Como a API real: redefinir encerra as sessões abertas.
    localStorage.removeItem(CHAVE_SESSAO);
    return HttpResponse.json({ status: true });
  }),

  http.post(`${BASE}/sign-out`, () => {
    localStorage.removeItem(CHAVE_SESSAO);
    return HttpResponse.json({ success: true });
  }),
];
