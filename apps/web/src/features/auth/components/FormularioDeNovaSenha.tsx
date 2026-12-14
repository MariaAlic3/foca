import { useRef, useState, type SyntheticEvent } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/lib/ui/alert';
import { Button } from '@/lib/ui/button';
import { CampoDeSenha } from './CampoDeSenha';

const esquemaDaSenha = z
  .string()
  .min(1, 'Informe a nova senha.')
  .min(8, 'A senha precisa ter pelo menos 8 caracteres.')
  .max(128, 'A senha pode ter no máximo 128 caracteres.');

interface PropsNovaSenha {
  /** Devolve a mensagem de erro, ou nada se a senha foi alterada. */
  aoEnviar: (senha: string) => Promise<string | undefined>;
}

/** Nova senha depois do link do e-mail. Sem campo de confirmação: o botão de mostrar a senha serve para conferir. */
export function FormularioDeNovaSenha({ aoEnviar }: PropsNovaSenha) {
  const [erroDeCampo, setErroDeCampo] = useState<string>();
  const [erroGeral, setErroGeral] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const refSenha = useRef<HTMLInputElement>(null);

  async function enviar(evento: SyntheticEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral(undefined);
    const resultado = esquemaDaSenha.safeParse(new FormData(evento.currentTarget).get('senha'));
    if (!resultado.success) {
      setErroDeCampo(z.flattenError(resultado.error).formErrors[0]);
      refSenha.current?.focus();
      return;
    }
    setErroDeCampo(undefined);
    setEnviando(true);
    const erro = await aoEnviar(resultado.data);
    // Com sucesso o portão troca de tela; só volta a habilitar o botão em caso de erro.
    if (erro) {
      setErroGeral(erro);
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate className="flex flex-col gap-4">
      {erroGeral && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{erroGeral}</AlertDescription>
        </Alert>
      )}
      <CampoDeSenha
        refInput={refSenha}
        id="nova-senha"
        name="senha"
        rotulo="Nova senha"
        autoComplete="new-password"
        erro={erroDeCampo}
      />
      <Button type="submit" disabled={enviando}>
        Salvar nova senha
      </Button>
    </form>
  );
}
