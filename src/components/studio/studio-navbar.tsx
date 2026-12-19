import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { LanguageSwitcher } from '@/components/landing/language-switcher';

export function StudioNavbar() {
  const { locale } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  const homeHref = localizedPath(locale, '/');
  const copy =
    locale === 'en'
      ? {
          badge: 'Photo Studio',
          home: 'Home',
          proposals: 'Proposals',
          solutions: 'Solutions',
          scenes: 'Scenes',
          plans: 'Pricing',
          cta: 'Create album',
          openMenu: 'Open menu',
          closeMenu: 'Close menu',
        }
      : locale === 'es'
        ? {
            badge: 'Estudio',
            home: 'Inicio',
            proposals: 'Propuestas',
            solutions: 'Soluciones',
            scenes: 'Escenas',
            plans: 'Planes',
            cta: 'Crear álbum',
            openMenu: 'Abrir menú',
            closeMenu: 'Cerrar menú',
          }
        : {
            badge: 'Estúdio',
            home: 'Início',
            proposals: 'Propostas',
            solutions: 'Soluções',
            scenes: 'Cenários',
            plans: 'Planos',
            cta: 'Criar álbum',
            openMenu: 'Abrir menu',
            closeMenu: 'Fechar menu',
          };

  const navLinks = [
    { label: copy.home, href: homeHref, isRoute: true },
    { label: ALBUM_LAUNCH_ONLY ? `${copy.proposals} · ${locale === 'en' ? 'Coming soon' : locale === 'es' ? 'Próximamente' : 'Em breve'}` : copy.proposals, href: '/propostas', isRoute: true },
    { label: ALBUM_LAUNCH_ONLY ? `${copy.solutions} · ${locale === 'en' ? 'Coming soon' : locale === 'es' ? 'Próximamente' : 'Em breve'}` : copy.solutions, href: '/solucoes', isRoute: true },
    { label: copy.scenes, href: '#galeria', isRoute: false },
    { label: copy.plans, href: '#pacotes', isRoute: false },
  ];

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
          <Link href={homeHref} className="group flex items-center gap-2.5" aria-label="Clauthor">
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
            {copy.badge}
          </span>
        </div>

        <ul className="hidden items-center gap-7 md:flex">
          {navLinks.map((link) => (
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
          <div className="hidden sm:block">
            <LanguageSwitcher />
          </div>
          <a
            href="#criar"
            className="hidden items-center justify-center rounded-full bg-[#111111] px-4 py-2 text-[13px] font-semibold text-white transition-all duration-200 hover:-translate-y-px hover:bg-black sm:inline-flex"
          >
            {copy.cta}
          </a>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="studio-mobile-menu"
            aria-label={open ? copy.closeMenu : copy.openMenu}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6D3CB] text-[#111111] transition-colors hover:bg-[#F3F1EC] md:hidden"
          >
            {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {open ? (
        <div id="studio-mobile-menu" className="border-t border-[#E7E5DF] bg-[#FAF9F6] px-5 pb-6 pt-4 md:hidden">
          <ul className="flex flex-col gap-1">
            {navLinks.map((link) => (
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
          <div className="mt-3 pt-2">
            <LanguageSwitcher variant="inline" />
          </div>
          <a
            href="#criar"
            onClick={() => setOpen(false)}
            className="mt-4 flex w-full items-center justify-center rounded-full bg-[#111111] px-5 py-3 text-sm font-semibold text-white"
          >
            {copy.cta}
          </a>
        </div>
      ) : null}
    </header>
  );
}
