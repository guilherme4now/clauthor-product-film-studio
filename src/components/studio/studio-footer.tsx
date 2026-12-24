import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';

const FOOTER_LINKS = [
  { label: 'Galeria', href: '#galeria' },
  { label: 'Como funciona', href: '#como-funciona' },
  { label: 'Termos de uso', href: '/termos-uso' },
  { label: 'Política de privacidade', href: '/politica-privacidade' },
];

export function StudioFooter({ campaignHref, order = false }: { campaignHref?: string; order?: boolean } = {}) {
  const links = campaignHref ? FOOTER_LINKS.filter(link => link.href !== "#como-funciona").map(link => link.href === "#galeria" && order ? { ...link, href: `${campaignHref}#galeria` } : link) : FOOTER_LINKS;
  return (
    <footer className="border-t border-white/[0.06] bg-[#070708] px-5 py-14 sm:px-8">
      <div className={`mx-auto grid max-w-7xl gap-10 ${campaignHref ? "md:grid-cols-2" : "md:grid-cols-[1.5fr_1fr_1fr]"}`}>
        <div>
          <Image
            src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
            alt="Clauthor"
            width={112}
            height={30}
            priority
            className="h-6 w-auto brightness-0 invert"
          />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-zinc-500">
            Estúdio criativo orientado por inteligência artificial com direção de arte, fotografia e preservação de identidade.
          </p>
        </div>

        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">Navegação</h3>
          <ul className="mt-4 flex flex-col gap-2.5">
            {links.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="text-sm text-zinc-400 transition-colors hover:text-white">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        {!campaignHref && <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">Plataforma</h3>
          <ul className="mt-4 flex flex-col gap-2.5">
            <li>
              <Link href="/space" className="text-sm text-zinc-400 transition-colors hover:text-white">
                Abrir Chat do Clauthor
              </Link>
            </li>
            <li>
              <Link href="/" className="text-sm text-zinc-400 transition-colors hover:text-white">
                Página inicial
              </Link>
            </li>
          </ul>
        </div>}
      </div>

      <div className="mx-auto mt-12 flex max-w-7xl flex-col gap-2 border-t border-white/[0.06] pt-6 text-xs text-zinc-600 sm:flex-row sm:justify-between">
        <span>Clauthor. Todos os direitos reservados.</span>
        <span>As imagens exibidas são referências editoriais do estúdio.</span>
      </div>
    </footer>
  );
}
