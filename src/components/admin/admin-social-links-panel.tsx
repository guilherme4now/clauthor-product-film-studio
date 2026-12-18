import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { EMPTY_SOCIAL_LINKS, SOCIAL_NETWORKS, normalizeSocialLinks, type SocialLinks } from '@/lib/site/social-links';
import { getAdminSocialLinks, saveAdminSocialLinks } from '@/lib/site/social-links.functions';

export function AdminSocialLinksPanel() {
  const read = useServerFn(getAdminSocialLinks);
  const save = useServerFn(saveAdminSocialLinks);
  const [links, setLinks] = useState<SocialLinks>({ ...EMPTY_SOCIAL_LINKS });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    read().then(value => { if (active) { setLinks(value); setLoaded(true); } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Não foi possível carregar os links.'); });
    return () => { active = false; };
  }, [read]);
  async function submit() {
    if (!loaded || saving) return;
    setError(''); setNotice(''); setSaving(true);
    try {
      const value = await save({ data: normalizeSocialLinks(links) });
      setLinks(value); setNotice('Links salvos. O rodapé exibirá somente as redes configuradas.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível salvar.'); }
    finally { setSaving(false); }
  }
  return (
    <section className="admin-card" style={{ padding: 20, maxWidth: 660 }}>
      <h3>Redes sociais do Clauthor</h3>
      <p>Informe os links oficiais. Campos vazios ocultam os ícones no rodapé do site.</p>
      <form onSubmit={event => { event.preventDefault(); void submit(); }} style={{ display: 'grid', gap: 14, marginTop: 16 }}>
        {SOCIAL_NETWORKS.map(({ key, label, host }) => (
          <label key={key} style={{ display: 'grid', gap: 5 }}>
            <span>{label}</span>
            <input className="ds-input" type="url" placeholder={`https://${host}/seu-perfil`} value={links[key]}
              disabled={!loaded || saving} onChange={event => { setLinks(previous => ({ ...previous, [key]: event.target.value })); setNotice(''); }} />
          </label>
        ))}
        {error && <p role="alert" style={{ color: '#f87171' }}>{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!loaded && !error && <p role="status">Carregando configurações…</p>}
        <button className="ds-btn ds-btn-primary" disabled={!loaded || saving} type="submit">{saving ? 'Salvando…' : 'Salvar redes sociais'}</button>
      </form>
    </section>
  );
}
