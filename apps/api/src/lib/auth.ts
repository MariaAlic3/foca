import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { fromNodeHeaders } from 'better-auth/node';
import type { SessionResolver } from '../middlewares/require-auth.js';
import type { EmailProvider } from '../providers/email/types.js';
import type { Config } from './config.js';
import type { Logger } from './logger.js';
import type { PrismaClient } from './prisma.js';

export const AUTH_BASE_PATH = '/api/v1/auth';

/** Segredo só para desenvolvimento local. Em produção a config exige BETTER_AUTH_SECRET de 32+ caracteres. */
const SEGREDO_DE_DESENVOLVIMENTO = 'segredo-somente-para-desenvolvimento-local-0123456789';

type AuthConfig = Pick<Config, 'NODE_ENV' | 'PORT' | 'WEB_ORIGIN' | 'BETTER_AUTH_SECRET' | 'BETTER_AUTH_URL'>;

/** Banco do Better Auth: o adaptador do Prisma em produção; os testes passam o adaptador de memória. */
type BancoDoAuth = Parameters<typeof betterAuth>[0]['database'];

export function prismaParaAuth(prisma: PrismaClient): BancoDoAuth {
  return prismaAdapter(prisma, { provider: 'postgresql' });
}

function textoDeRedefinicao(url: string): string {
  return [
    'Olá!',
    '',
    'Recebemos um pedido para redefinir a senha da sua conta no FOCA. Para escolher uma nova senha, abra o link abaixo (ele vale por 1 hora):',
    '',
    url,
    '',
    'Se você não pediu isso, ignore este e-mail: sua senha continua a mesma.',
  ].join('\n');
}

/**
 * Instância do Better Auth (cadastro e login por e-mail e senha, sessão em cookie).
 * Rotas em /api/v1/auth/*. O cookie é httpOnly e, em produção, Secure e SameSite=Lax:
 * funciona porque o front usa o rewrite /api da Vercel e fica no mesmo domínio.
 */
export function createAuth(
  config: AuthConfig,
  database: BancoDoAuth,
  email: EmailProvider,
  logger?: Pick<Logger, 'warn'>,
) {
  const emProducao = config.NODE_ENV === 'production';
  return betterAuth({
    appName: 'FOCA',
    database,
    basePath: AUTH_BASE_PATH,
    baseURL: config.BETTER_AUTH_URL ?? `http://localhost:${String(config.PORT)}`,
    secret: config.BETTER_AUTH_SECRET ?? (emProducao ? undefined : SEGREDO_DE_DESENVOLVIMENTO),
    trustedOrigins: [config.WEB_ORIGIN],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      // Recuperação de senha: o link vale 1 hora e, ao redefinir, todas as sessões abertas são encerradas.
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => {
        // Sem `await`: a resposta não pode demorar mais para e-mail existente do que para inexistente (enumeração de contas).
        void email
          .send({ to: user.email, subject: 'Redefinir a senha do FOCA', text: textoDeRedefinicao(url) })
          .catch((falha: unknown) => {
            logger?.warn(
              { provedor: email.name, motivo: falha instanceof Error ? falha.message : 'desconhecido' },
              'Falha ao enviar o e-mail de redefinição de senha',
            );
          });
        return Promise.resolve();
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      // Explícito: o Better Auth desliga esta checagem em NODE_ENV=test. Ela garante que o link de redefinição só volta ao WEB_ORIGIN.
      disableOriginCheck: false,
      useSecureCookies: emProducao,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Liga o requireAuth à sessão real: lê o cookie da requisição e devolve só o id do usuário. */
export function createSessionResolver(auth: Auth): SessionResolver {
  return async (req) => {
    const sessao = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    return sessao ? { id: sessao.user.id } : null;
  };
}
