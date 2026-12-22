import { useRef, useState, type SyntheticEvent } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/lib/ui/alert';
import { LinkDePrivacidade } from '@/features/privacidade/LinkDePrivacidade';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { Label } from '@/lib/ui/label';
import type { DadosDeAcesso } from '../services/acesso';
import { CampoDeSenha } from './CampoDeSenha';

export type ModoDeAcesso = 'entrar' | 'cadastrar';

interface PropsFormulario {
  modo: ModoDeAcesso;
  /** Devolve a mensagem de erro, ou nada se deu certo. */
  aoEnviar: (dados: DadosDeAcesso) => Promise<string | undefined>;
}

type Campo = 'email' | 'senha';
type Erros = Partial<Record<Campo, string>>;

const esquemaDeEntrada = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail.').pipe(z.email('Informe um e-mail válido.')),
  senha: z.string().min(1, 'Informe a senha.'),
});

const esquemaDeCadastro = esquemaDeEntrada.extend({
  senha: z.string().min(1, 'Informe a senha.').min(8, 'A senha precisa ter pelo menos 8 caracteres.'),
});

export function FormularioDeAcesso({ modo, aoEnviar }: PropsFormulario) {
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const refEmail = useRef<HTMLInputElement>(null);
  const refSenha = useRef<HTMLInputElement>(null);
  const cadastro = modo === 'cadastrar';

  async function enviar(evento: SyntheticEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral(undefined);

    const dados = new FormData(evento.currentTarget);
    const resultado = (cadastro ? esquemaDeCadastro : esquemaDeEntrada).safeParse({
      email: dados.get('email'),
      senha: dados.get('senha'),
    });

    if (!resultado.success) {
      const campos = z.flattenError(resultado.error).fieldErrors;
      const novos: Erros = { email: campos.email?.[0], senha: campos.senha?.[0] };
      setErros(novos);
      (novos.email ? refEmail : refSenha).current?.focus();
      return;
    }

    setErros({});
    setEnviando(true);
    const erro = await aoEnviar(resultado.data);
    setErroGeral(erro);
    // Com sucesso mantém o botão desligado: o portão troca a tela assim que a sessão chega, e um segundo clique repetiria o envio.
    if (erro) {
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

      <div className="flex flex-col gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input
          ref={refEmail}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          aria-invalid={erros.email ? true : undefined}
          aria-describedby={erros.email ? 'erro-email' : undefined}
        />
        {erros.email && (
          <p id="erro-email" className="text-sm text-destructive">
            {erros.email}
          </p>
        )}
      </div>

      <CampoDeSenha
        refInput={refSenha}
        id="senha"
        name="senha"
        autoComplete={cadastro ? 'new-password' : 'current-password'}
        erro={erros.senha}
      />

      <Button type="submit" disabled={enviando}>
        {cadastro ? 'Criar conta' : 'Entrar'}
      </Button>
      <LinkDePrivacidade className="text-center" />
    </form>
  );
}
