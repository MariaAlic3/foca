import { Eye, EyeOff } from 'lucide-react';
import { useState, type Ref } from 'react';
import { Input } from '@/lib/ui/input';
import { Label } from '@/lib/ui/label';

interface PropsCampoDeSenha {
  id: string;
  name: string;
  rotulo?: string;
  autoComplete: 'current-password' | 'new-password';
  erro?: string | undefined;
  /** Aponta para o campo (para focar quando a validação falha). */
  refInput?: Ref<HTMLInputElement>;
  desabilitado?: boolean;
}

/**
 * Campo de senha com o botão de mostrar e ocultar. Começa oculto; o botão tem nome acessível e `aria-pressed`.
 * O valor continua no próprio campo: mostrar só troca o tipo, não copia a senha para outro lugar.
 */
export function CampoDeSenha({
  id,
  name,
  rotulo = 'Senha',
  autoComplete,
  erro,
  refInput,
  desabilitado,
}: PropsCampoDeSenha) {
  const [visivel, setVisivel] = useState(false);
  const idDoErro = `erro-${id}`;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <div className="relative">
        <Input
          ref={refInput}
          id={id}
          name={name}
          type={visivel ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          disabled={desabilitado}
          className="pr-10"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? idDoErro : undefined}
        />
        <button
          type="button"
          aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visivel}
          disabled={desabilitado}
          onClick={() => {
            setVisivel((atual) => !atual);
          }}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
        >
          {visivel ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
      {erro && (
        <p id={idDoErro} className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
