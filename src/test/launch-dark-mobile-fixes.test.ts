import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

describe('Launch fixes: dark theme, direct chat root, chat buttons, and mobile layout', () => {
  it('keeps public pages in the dark theme without forcing .public-site into light mode', () => {
    const stylesCss = read('src/styles.css');
    const landingCss = read('src/styles/landing.css');

    expect(stylesCss).not.toMatch(/\.light,\s*\.public-site\s*\{/);
    expect(stylesCss).toContain('--surface-1: var(--surface);');
    expect(stylesCss).toContain('--text-1: var(--text);');
    expect(stylesCss).toContain('--border-1: var(--border);');

    expect(landingCss).toContain('.public-site.is-clay');
    expect(landingCss).toContain('--bg: #07070a;');
    expect(landingCss).toMatch(/\.public-site\.is-clay\.album-public-surface\s*\{[^}]*--bg: #faf9f6;/);
    expect(landingCss.match(/\.public-site\.is-clay\s*\{[^}]*\}/)?.[0]).not.toContain('#faf9f6');
  });

  it('routes root (/) and /app straight into the user panel without login wall or forced admin redirect', () => {
    const indexRoute = read('src/routes/index.tsx');
    const appRoute = read('src/routes/app.tsx');
    const directEntry = read('src/components/pages/direct-app-entry.tsx');
    const authGuard = read('src/lib/auth-guard.ts');
    const authPanel = read('src/components/auth/auth-panel.tsx');

    expect(indexRoute).toContain('DirectAppEntry');
    expect(indexRoute).toContain('ssr: false');
    expect(appRoute).toContain('DirectAppEntry');
    expect(directEntry).toContain("params.get('landing') === '1'");
    expect(directEntry).toContain('LazySpacePage');
    expect(directEntry).not.toContain('AuthPanel');
    expect(authGuard).toContain("requiredRole !== 'optional'");
    expect(authGuard).not.toContain("if (requiredRole === 'user' && result.role === 'admin')");
    expect(authPanel).not.toContain("router.replace('/admin')");
  });

  it('fixes mobile sidebar breakpoint, 4-column bottom dock, opaque agent drawer, and team popover', () => {
    const appShell = read('src/components/app-shell.tsx');
    const mobileCss = read('src/styles/mobile-app-experience.css');
    const chatStudioCss = read('src/styles/chat-studio.css');
    const appCss = read('src/styles/app.css');

    expect(appShell).toContain('window.innerWidth < 768');
    expect(appShell).not.toContain('window.innerWidth <= 1024');
    expect(appShell).toContain("width: 'min(320px, calc(100vw - 24px))'");

    expect(mobileCss).toContain('grid-template-columns: repeat(4, minmax(0, 1fr));');
    expect(mobileCss).toContain('.ms-chat-hero-input');
    expect(mobileCss).toContain('.app-main:has(.cl-mobile-app-dock)');
    expect(mobileCss).toContain('.ms-soft-credit-toast');

    expect(chatStudioCss).toContain('background: var(--surface) !important;');
    expect(chatStudioCss).toMatch(/@media \(max-width: 768px\)\s*\{\s*\.cts-popover\s*\{[\s\S]*?position: fixed;/);

    expect(appCss).toMatch(/@media \(max-width:768px\)\s*\{[\s\S]*?\.aw-live-pillbar\s*\{[^}]*overflow:visible;/);
  });

  it('allows sending chat messages with attachments only and only enables the album card in the launch showcase', () => {
    const spacePage = read('src/components/pages/space-page.tsx');

    expect(spacePage).toContain('disabled={routing || homeUploading || (!freeText.trim() && homeAttachments.length === 0)}');
    const showcase = spacePage.split('aria-label="Soluções principais"')[1].split('{/* Subtle minimal toggle')[0];
    expect(showcase.match(/<button\b/g)).toHaveLength(1);
    const upcoming = showcase.match(/<article\b[\s\S]*?<\/article>/g) ?? [];
    expect(upcoming).toHaveLength(4);
    for (const card of upcoming) {
      expect(card).toContain('ms-visual-studio-upcoming');
      expect(card).toContain('>EM BREVE<');
      expect(card).not.toMatch(/onClick=|<button\b|<Link\b|href=/);
    }
    expect(showcase).toContain('onClick={openStudioInChat}');
    expect(showcase).toContain('Logo SVG e site com um clique');
    expect(showcase).not.toContain('TESTE INTERNO');
    expect(showcase).not.toContain('COMERCIAL');
    expect(spacePage).toContain('!ALBUM_LAUNCH_ONLY && !albumRestricted && showMoreSuggestions');
  });
});
