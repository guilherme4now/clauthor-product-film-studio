import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { ORDER_HREF } from '@/lib/studio-content';

const NAV_LINKS = [
  { label: 'Galeria', href: '#galeria' },
  { label: 'Como funciona', href: '#como-funciona' },
  { label: 'Planos', href: '#pacotes' },
  { label: 'FAQ', href: '#faq' },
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
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled || open
          ? 'border-b border-white/[0.08] bg-[#070708]/85 backdrop-blur-2xl'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-3">
          <a href="#topo" className="group flex items-center gap-2.5" aria-label="Clauthor Estúdio">
            <Image
              src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
              alt="Clauthor"
              width={108}
              height={30}
              priority
              className="h-6 w-auto brightness-0 invert transition-opacity duration-200 group-hover:opacity-80"
            />
          </a>
          <span className="hidden h-3.5 w-px bg-white/15 sm:inline-block" aria-hidden="true" />
          <span className="hidden text-[11px] font-medium uppercase tracking-[0.2em] text-zinc-400 sm:inline-block">
            Estúdio
          </span>
        </div>

        <ul className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="text-[13px] font-medium text-zinc-400 transition-colors duration-200 hover:text-white"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2.5">
          <Link
            href="/space"
            className="hidden items-center gap-1 rounded-full px-3.5 py-2 text-[13px] font-medium text-zinc-300 transition-colors hover:text-white sm:inline-flex"
          >
            Entrar no chat
            <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
          </Link>
          <a
            href={ORDER_HREF}
            className="hidden items-center justify-center rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#070708] transition-all duration-200 hover:-translate-y-px hover:bg-zinc-200 sm:inline-flex"
          >
            Criar álbum
          </a>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="studio-mobile-menu"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 text-white transition-colors hover:bg-white/10 md:hidden"
          >
            {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {open ? (
        <div id="studio-mobile-menu" className="border-t border-white/[0.08] bg-[#070708] px-5 pb-6 pt-4 md:hidden">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-white"
                >
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                href="/space"
                onClick={() => setOpen(false)}
                className="block rounded-xl px-3 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-white"
              >
                Entrar no chat
              </Link>
            </li>
          </ul>
          <a
            href={ORDER_HREF}
            onClick={() => setOpen(false)}
            className="mt-4 flex w-full items-center justify-center rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#070708]"
          >
            Criar álbum
          </a>
        </div>
      ) : null}
    </header>
  );
}
