import Image from '@/lib/next-compat/image';

const FOOTER_LINKS = [
  { label: 'Como funciona', href: '#como-funciona' },
  { label: 'Termos de uso', href: '/termos-uso' },
  { label: 'Política de privacidade', href: '/politica-privacidade' },
];

export function StudioFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#0A0A0B] px-5 py-14 sm:px-8">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <Image
              src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
              alt="Clauthor"
              width={120}
              height={32}
              priority
              className="h-7 w-auto brightness-0 invert"
            />
          </div>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-zinc-400">
            Álbuns de imagens criados por times de agentes de inteligência artificial, preservando a sua identidade.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-300">Navegação</h3>
          <ul className="mt-5 flex flex-col gap-3">
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="text-sm text-zinc-400 transition-colors duration-200 hover:text-white">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-300">Contato</h3>
          <p className="mt-5 text-sm leading-relaxed text-zinc-400">
            O canal de contato será divulgado antes do lançamento.
          </p>
        </div>
      </div>

      <div className="mx-auto mt-12 flex max-w-7xl flex-col gap-2 border-t border-white/10 pt-6 text-xs text-zinc-500 sm:flex-row sm:justify-between">
        <span>Clauthor. Todos os direitos reservados.</span>
        <span>As imagens exibidas são referências de criação.</span>
      </div>
    </footer>
  );
}
