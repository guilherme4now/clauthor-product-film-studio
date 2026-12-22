import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, LoaderCircle, RefreshCw } from 'lucide-react';
import { MODULES, type ModuleId } from '@/lib/space/module-visibility';
import { setModuleVisibility } from '@/lib/space/module-visibility.functions';
import { MODULE_VISIBILITY_KEY, useModuleVisibility } from '@/lib/space/use-module-visibility';

export function AdminModulesPanel() {
  const query = useModuleVisibility();
  const save = useServerFn(setModuleVisibility);
  const client = useQueryClient();
  const [saving, setSaving] = useState<ModuleId | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function toggle(moduleId: ModuleId, visible: boolean) {
    setSaving(moduleId); setError(''); setNotice('');
    try {
      const result = await save({ data: { moduleId, visible } });
      if (!result.ok) throw new Error('Não foi possível salvar.');
      await client.invalidateQueries({ queryKey: MODULE_VISIBILITY_KEY });
      setNotice(visible ? 'Módulo exibido no painel do cliente.' : 'Módulo ocultado no painel do cliente.');
    } catch {
      setError('Não foi possível confirmar a alteração. Atualize e tente novamente.');
    } finally { setSaving(null); }
  }
  return (
    <section className="ds-card" aria-label="Visibilidade dos módulos">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <h2>Visibilidade para clientes</h2>
        <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={14} /> Atualizar</button>
      </div>
      <p>Oculte módulos sem apagar trabalhos, alterar créditos ou cancelar assinaturas. As permissões e recursos em desenvolvimento continuam valendo.</p>
      {query.isPending && <p role="status">Carregando módulos…</p>}
      {(query.isError || query.data?.configured === false) && <p role="alert">Configuração indisponível. Aplique a migração do banco e tente atualizar. A configuração anterior do site será mantida enquanto a tabela ainda não existir.</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!query.isPending && !query.isError && query.data?.configured === true && <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
        {MODULES.map(({ id, label }) => {
          const visible = query.flags[id];
          return <article key={id} className="ds-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <strong>{label}</strong>
            <span>{visible ? 'Visível' : 'Oculto'}</span>
            <button type="button" className="ds-btn ds-btn-secondary" disabled={saving !== null} onClick={() => void toggle(id, !visible)} aria-label={visible ? 'Ocultar ' + label : 'Exibir ' + label}>
              {saving === id ? <LoaderCircle className="ms-spinner" size={16} /> : visible ? <EyeOff size={16} /> : <Eye size={16} />}
              {visible ? 'Ocultar' : 'Exibir'}
            </button>
          </article>;
        })}
      </div>}
    </section>
  );
}
