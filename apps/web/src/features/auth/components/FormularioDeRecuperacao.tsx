import { useRef, useState, type SyntheticEvent } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/lib/ui/alert';
import { Button } from '@/lib/ui/button';
import { Input } from '@/lib/ui/input';
import { Label } from '@/lib/ui/label';

export const AVISO_DE_LINK_ENVIADO =
  'Se existir uma conta com este e-mail, enviamos um link para redefinir a senha. Ele vale por 1 hora. Confira também a caixa de spam.';

const esquemaDoEmail = z.string().trim().min(1, 'Informe o e-mail.').pipe(z.email('Informe um e-mail válido.'));

interface PropsRecuperacao {
  /** Devolve a mensagem de erro, ou nada se o pedido foi aceito. */
  aoEnviar: (email: string) => Promise<string | undefined>;
}

/** Pede o link de redefinição. A resposta é sempre a mesma: a tela não revela se o e-mail tem conta. */
export function FormularioDeRecuperacao({ aoEnviar }: PropsRecuperacao) {
  const [erroDeCampo, setErroDeCampo] = useState<string>();
  const [erroGeral, setErroGeral] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const refEmail = useRef<HTMLInputElement>(null);

  async function enviar(evento: SyntheticEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral(undefined);
    setEnviado(false);
    const resultado = esquemaDoEmail.safeParse(new FormData(evento.currentTarget).get('email'));
    if (!resultado.success) {
      setErroDeCampo(z.flattenError(resultado.error).formErrors[0]);
      refEmail.current?.focus();
      return;
    }
    setErroDeCampo(undefined);
    setEnviando(true);
    const erro = await aoEnviar(resultado.data);
    setEnviando(false);
    if (erro) setErroGeral(erro);
    else setEnviado(true);
  }

  return (
    <form onSubmit={(e) => void enviar(e)} noValidate className="flex flex-col gap-4">
      {erroGeral && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{erroGeral}</AlertDescription>
        </Alert>
      )}
      {enviado && (
        <Alert role="status">
          <AlertDescription>{AVISO_DE_LINK_ENVIADO}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="email-recuperacao">E-mail da sua conta</Label>
        <Input
          ref={refEmail}
          id="email-recuperacao"
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          aria-invalid={erroDeCampo ? true : undefined}
          aria-describedby={erroDeCampo ? 'erro-email-recuperacao' : undefined}
        />
        {erroDeCampo && (
          <p id="erro-email-recuperacao" className="text-sm text-destructive">
            {erroDeCampo}
          </p>
        )}
      </div>
      <Button type="submit" disabled={enviando}>
        {enviado ? 'Enviar de novo' : 'Enviar link'}
      </Button>
    </form>
  );
}
