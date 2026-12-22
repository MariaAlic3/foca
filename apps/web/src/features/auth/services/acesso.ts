import { MENSAGEM_GENERICA } from '@/lib/api/cliente';
import { clienteDeAuth } from './clienteDeAuth';

export interface DadosDeAcesso {
  email: string;
  senha: string;
}

/** Mensagens em português para os códigos do Better Auth. O texto original (em inglês) não vai para a tela. */
const MENSAGENS_POR_CODIGO: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'E-mail ou senha incorretos.',
  USER_ALREADY_EXISTS: 'Já existe uma conta com este e-mail. Entre ou use outro e-mail.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com este e-mail. Entre ou use outro e-mail.',
  INVALID_TOKEN: 'Este link venceu ou já foi usado. Peça um novo.',
  PASSWORD_TOO_SHORT: 'A senha precisa ter pelo menos 8 caracteres.',
  PASSWORD_TOO_LONG: 'A senha pode ter no máximo 128 caracteres.',
};

function mensagemDoErro(erro: { code?: string } | null | undefined): string | undefined {
  if (!erro) {
    return undefined;
  }
  return (erro.code && MENSAGENS_POR_CODIGO[erro.code]) ?? MENSAGEM_GENERICA;
}

async function protegido(acao: () => Promise<{ error: { code?: string } | null }>): Promise<string | undefined> {
  try {
    const { error } = await acao();
    return mensagemDoErro(error);
  } catch {
    // Falha de rede: sem detalhes técnicos na tela.
    return MENSAGEM_GENERICA;
  }
}

/** O Better Auth exige um nome; o formulário só pede e-mail e senha, então usa a parte local do e-mail. */
export function cadastrar({ email, senha }: DadosDeAcesso) {
  return protegido(() => clienteDeAuth.signUp.email({ email, password: senha, name: email.split('@')[0] ?? email }));
}

export function entrar({ email, senha }: DadosDeAcesso) {
  return protegido(() => clienteDeAuth.signIn.email({ email, password: senha }));
}

export function sair() {
  return protegido(() => clienteDeAuth.signOut());
}

/**
 * Pede o link de redefinição por e-mail. A API responde igual exista ou não a conta (não revela quem tem conta),
 * então um sucesso aqui não diz se o e-mail foi enviado. O link volta para a raiz do app com `?token=` (ver `useLinkDeRedefinicao`).
 */
export function pedirRedefinicao(email: string) {
  return protegido(() => clienteDeAuth.requestPasswordReset({ email, redirectTo: `${window.location.origin}/` }));
}

/** Define a nova senha com o token do link. Com sucesso a API encerra as sessões abertas. */
export function redefinirSenha({ token, senha }: { token: string; senha: string }) {
  return protegido(() => clienteDeAuth.resetPassword({ newPassword: senha, token }));
}
