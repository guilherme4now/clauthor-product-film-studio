
import Image from '@/lib/next-compat/image';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { ORDER_HREF } from '@/lib/studio-content';

const NAV_LINKS = [
  { label: 'Como funciona', href: '#como-funciona' },
  { label: 'Galeria', href: '#galeria' },
  { label: 'Pacotes', href: '#pacotes' },
  { label: 'FAQ', href: '#faq' },
];

export function StudioNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled || open
          ? 'border-b border-white/10 bg-[#0A0A0B]/90 backdrop-blur-xl'
          : 'border-b border-transparent bg-transparent'
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <a href="#topo" className="group flex items-center gap-2.5" aria-label="Clauthor Studio">
          <Image
            src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
            alt="Clauthor"
            width={110}
            height={32}
            priority
            className="h-7 w-auto brightness-0 invert transition-transform duration-300 group-hover:scale-105"
          />
        </a>

        <ul className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="text-sm text-zinc-300 transition-colors duration-200 hover:text-[#E5484D]"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-3">
          <a
            href={ORDER_HREF}
            className="hidden rounded-full bg-[#E5484D] px-5 py-2.5 text-xs font-semibold tracking-wide text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#DC2626] hover:shadow-[0_10px_30px_-10px_rgba(229,72,77,0.9)] sm:inline-flex"
          >
            CRIAR MEU ÁLBUM
          </a>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="studio-mobile-menu"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white transition-colors hover:bg-white/10 md:hidden"
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {open ? (
        <div id="studio-mobile-menu" className="border-t border-white/10 bg-[#0A0A0B] px-5 pb-6 pt-4 md:hidden">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-3 py-3 text-base text-zinc-200 transition-colors hover:bg-white/5 hover:text-white"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <a
            href={ORDER_HREF}
            onClick={() => setOpen(false)}
            className="mt-4 flex w-full items-center justify-center rounded-full bg-[#E5484D] px-5 py-3 text-sm font-semibold tracking-wide text-white"
          >
            CRIAR MEU ÁLBUM
          </a>
        </div>
      ) : null}
    </header>
  );
}
