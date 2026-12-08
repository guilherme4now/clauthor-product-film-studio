import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Início', href: '/', isRoute: true },
  { label: 'Propostas', href: '/propostas', isRoute: true },
  { label: 'Soluções', href: '/solucoes', isRoute: true },
  { label: 'Cenários 2K', href: '#galeria', isRoute: false },
  { label: 'Planos', href: '#pacotes', isRoute: false },
];

export function StudioNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-all duration-300 ${
        scrolled || open
          ? 'border-[#E7E5DF] bg-[#FAF9F6]/92 backdrop-blur-2xl'
          : 'border-[#E7E5DF]/70 bg-[#FAF9F6]/85 backdrop-blur-xl'
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2.5" aria-label="Clauthor Estúdio">
            <Image
              src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
              alt="Clauthor"
              width={108}
              height={30}
              priority
              className="h-6 w-auto transition-opacity duration-200 group-hover:opacity-80"
            />
          </Link>
          <span className="hidden h-3.5 w-px bg-[#D6D3CB] sm:inline-block" aria-hidden="true" />
          <span className="hidden font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#71717A] sm:inline-block">
            Estúdio 2K
          </span>
        </div>

        <ul className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              {link.isRoute ? (
                <Link
                  href={link.href}
                  className="text-[13px] font-medium text-[#52525B] transition-colors duration-200 hover:text-[#111111]"
                >
                  {link.label}
                </Link>
              ) : (
                <a
                  href={link.href}
                  className="text-[13px] font-medium text-[#52525B] transition-colors duration-200 hover:text-[#111111]"
                >
                  {link.label}
                </a>
              )}
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2.5">
          <Link
            href="/space?view=studio&album=natal"
            className="hidden items-center justify-center rounded-full bg-[#111111] px-4 py-2 text-[13px] font-semibold text-white transition-all duration-200 hover:-translate-y-px hover:bg-black sm:inline-flex"
          >
            Criar álbum 2K
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="studio-mobile-menu"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6D3CB] text-[#111111] transition-colors hover:bg-[#F3F1EC] md:hidden"
          >
            {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {open ? (
        <div id="studio-mobile-menu" className="border-t border-[#E7E5DF] bg-[#FAF9F6] px-5 pb-6 pt-4 md:hidden">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                {link.isRoute ? (
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-xl px-3 py-2.5 text-sm font-medium text-[#52525B] transition-colors hover:bg-[#F3F1EC] hover:text-[#111111]"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-xl px-3 py-2.5 text-sm font-medium text-[#52525B] transition-colors hover:bg-[#F3F1EC] hover:text-[#111111]"
                  >
                    {link.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
          <Link
            href="/space?view=studio&album=natal"
            onClick={() => setOpen(false)}
            className="mt-4 flex w-full items-center justify-center rounded-full bg-[#111111] px-5 py-3 text-sm font-semibold text-white"
          >
            Criar álbum 2K
          </Link>
        </div>
      ) : null}
    </header>
  );
}
