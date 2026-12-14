import { useCallback, useState, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/lib/ui/alert';
import { Button } from '@/lib/ui/button';
import { cadastrar, entrar, pedirRedefinicao, redefinirSenha, sair } from '../services/acesso';
import { ContextoAcaoSair } from '../hooks/useAcaoSair';
import { useLinkDeRedefinicao } from '../hooks/useLinkDeRedefinicao';
import { useSessao } from '../hooks/useSessao';
import { FormularioDeAcesso, type ModoDeAcesso } from './FormularioDeAcesso';
import { FormularioDeNovaSenha } from './FormularioDeNovaSenha';
import { FormularioDeRecuperacao } from './FormularioDeRecuperacao';

const MENSAGEM_DE_SAIDA = 'Não foi possível sair. Tente de novo.';

export const AVISO_DE_LINK_VENCIDO = 'Este link venceu ou já foi usado. Peça um novo.';
export const AVISO_DE_SENHA_ALTERADA = 'Senha alterada. Entre com a nova senha.';

type Modo = ModoDeAcesso | 'esqueci' | 'redefinir';

const BOTAO_DE_LINK =
  'self-start rounded-sm text-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

const TEXTOS: Record<ModoDeAcesso, { titulo: string; troca: string; outro: ModoDeAcesso }> = {
  entrar: { titulo: 'Entrar', troca: 'Criar conta', outro: 'cadastrar' },
  cadastrar: { titulo: 'Criar conta', troca: 'Já tenho conta', outro: 'entrar' },
};

/** Sem sessão mostra login ou cadastro; com sessão mostra o conteúdo (a casca do app). */
export function PortaoDeSessao({ children }: { children: ReactNode }) {
  const { sessao, carregando, falhou, tentarNovamente } = useSessao();
  const [erroDeSaida, setErroDeSaida] = useState<string>();
  // O link do e-mail de recuperação chega com ?token= (ou ?error=INVALID_TOKEN) e é lido uma vez.
  const link = useLinkDeRedefinicao();
  const [modo, setModo] = useState<Modo>(link.token ? 'redefinir' : link.invalido ? 'esqueci' : 'entrar');
  const [aviso, setAviso] = useState<string | undefined>(link.invalido ? AVISO_DE_LINK_VENCIDO : undefined);
  const aoSair = useCallback(() => {
    setErroDeSaida(undefined);
    void sair().then((erro) => {
      if (erro) {
        setErroDeSaida(MENSAGEM_DE_SAIDA);
      } else {
        setModo('entrar');
      }
    });
  }, []);

  if (carregando) {
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Carregando…
      </p>
    );
  }

  if (sessao) {
    return (
      <ContextoAcaoSair.Provider value={aoSair}>
        {erroDeSaida && (
          <Alert variant="destructive" role="alert" className="m-3 w-auto">
            <AlertDescription>{erroDeSaida}</AlertDescription>
          </Alert>
        )}
        {children}
      </ContextoAcaoSair.Provider>
    );
  }

  if (falhou) {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 p-6">
        <Alert variant="destructive" role="alert">
          <AlertDescription>Não foi possível verificar sua sessão. Confira a conexão e tente de novo.</AlertDescription>
        </Alert>
        <Button type="button" variant="outline" onClick={tentarNovamente}>
          Tentar de novo
        </Button>
      </main>
    );
  }

  if (modo === 'esqueci' || modo === 'redefinir') {
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
        <h1 className="text-2xl font-semibold">{modo === 'esqueci' ? 'Recuperar senha' : 'Nova senha'}</h1>
        {aviso && (
          <Alert role="status">
            <AlertDescription>{aviso}</AlertDescription>
          </Alert>
        )}
        {modo === 'esqueci' ? (
          <>
            <p className="text-sm text-muted-foreground">
              Informe o e-mail da sua conta. Se ela existir, enviamos um link para você escolher uma nova senha.
            </p>
            <FormularioDeRecuperacao aoEnviar={pedirRedefinicao} />
          </>
        ) : (
          <FormularioDeNovaSenha
            aoEnviar={async (senha) => {
              const erro = await redefinirSenha({ token: link.token ?? '', senha });
              if (!erro) {
                setAviso(AVISO_DE_SENHA_ALTERADA);
                setModo('entrar');
              }
              return erro;
            }}
          />
        )}
        {modo === 'redefinir' && (
          <button
            type="button"
            className={BOTAO_DE_LINK}
            onClick={() => {
              setAviso(undefined);
              setModo('esqueci');
            }}
          >
            Pedir um novo link
          </button>
        )}
        <button
          type="button"
          className={BOTAO_DE_LINK}
          onClick={() => {
            setAviso(undefined);
            setModo('entrar');
          }}
        >
          Voltar para o login
        </button>
      </main>
    );
  }

  const textos = TEXTOS[modo];
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">{textos.titulo}</h1>
      {aviso && (
        <Alert role="status">
          <AlertDescription>{aviso}</AlertDescription>
        </Alert>
      )}
      <FormularioDeAcesso key={modo} modo={modo} aoEnviar={modo === 'entrar' ? entrar : cadastrar} />
      {modo === 'entrar' && (
        <button
          type="button"
          className={BOTAO_DE_LINK}
          onClick={() => {
            setAviso(undefined);
            setModo('esqueci');
          }}
        >
          Esqueci minha senha
        </button>
      )}
      <button
        type="button"
        className={BOTAO_DE_LINK}
        onClick={() => {
          setAviso(undefined);
          setModo(textos.outro);
        }}
      >
        {textos.troca}
      </button>
    </main>
  );
}
