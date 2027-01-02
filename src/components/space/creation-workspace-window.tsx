import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, ChevronDown, LoaderCircle, Maximize2, Minimize2, Minus, X } from 'lucide-react';

/**
 * A persistent, non-modal work window. Minimizing hides rather than unmounts the
 * existing editor (including its iframe, unsaved UI state and pending work).
 * Its ordinary DOM portal also lets existing payment/auth dialogs layer above it.
 */
export function CreationWorkspaceWindow({ title, minimized, onMinimize, onClose, children, footer, site = false }: {
  title: string;
  minimized: boolean;
  onMinimize: () => void;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  site?: boolean;
}) {
  const titleId = useId();
  const [maximized, setMaximized] = useState(site);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (minimized) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    heading.current?.focus({ preventScroll: true });
    return () => {
      const target = previousFocus.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, [minimized]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="cl-creation-window-layer" hidden={minimized}>
      <div className="cl-creation-window-backdrop" aria-hidden="true" onClick={onMinimize} />
      <section role="dialog" aria-labelledby={titleId} aria-modal="false"
        className="cl-creation-window" data-maximized={maximized} data-site={site}
        onKeyDown={(event) => {
          // Escape from a nested (portaled) dialog belongs to that dialog.
          if (event.key === 'Escape' && !event.defaultPrevented && event.currentTarget.contains(event.target as Node)) {
            event.preventDefault();
            event.stopPropagation();
            onMinimize();
          }
        }}>
        <header className="cl-creation-window-header">
          <h2 ref={heading} id={titleId} tabIndex={-1}>{title}</h2>
          <div className="cl-creation-window-actions">
            <button type="button" aria-label="Minimizar estúdio" title="Minimizar e voltar ao chat" onClick={onMinimize}><Minus size={19} /></button>
            <button type="button" className="cl-creation-window-resize" aria-label={maximized ? 'Restaurar tamanho da janela' : 'Expandir para tela inteira'} title={maximized ? 'Restaurar tamanho' : 'Tela inteira'} onClick={() => setMaximized(current => !current)}>
              {maximized ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
            </button>
            <button type="button" aria-label="Fechar estúdio" title="Fechar e voltar ao chat" onClick={onClose}><X size={21} /></button>
          </div>
        </header>
        <div className="cl-creation-window-body">{children}</div>
        {footer && <footer className="cl-creation-window-footer">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}

/** A single visible shortcut when minimized, without remounting the workspace. */
export function RestoreCreationWorkspace({ title, onRestore, onClose }: {
  title: string; onRestore: () => void; onClose: () => void;
}) {
  return <div className="cl-creation-restore">
    <button type="button" autoFocus onClick={onRestore}><Maximize2 size={17} aria-hidden="true" /><span>Retomar {title}</span></button>
    <button type="button" title="Fechar estúdio" aria-label="Fechar estúdio minimizado" onClick={onClose}><X size={18} /></button>
  </div>;
}

export function CreationWorkspaceCommand({ value, onChange, onSend, placeholder, disabled, busy, reply, suggestions, compact=false }: {
  value: string; onChange: (value: string) => void; onSend: () => void; placeholder: string;
  disabled?: boolean; busy?: boolean; reply?: string; suggestions?: Array<{label:string;text:string}>; compact?:boolean;
}) {
  const input=useRef<HTMLInputElement>(null);
  const [showSuggestions,setShowSuggestions]=useState(false);
  const choose=(item:{label:string;text:string})=>{onChange(item.text);setShowSuggestions(false);input.current?.focus();};
  return <div className="cl-creation-command" data-compact={compact}>
    {reply && <p className="cl-creation-command-reply" role="status" tabIndex={compact?0:undefined}>{reply}</p>}
    <div className={compact?'cl-site-command-row':undefined}>
      {!!suggestions?.length&&(compact?<div className="cl-site-shortcuts">
        <button type="button" className="cl-site-shortcuts-toggle" aria-expanded={showSuggestions} aria-label="Comandos rápidos do site" disabled={disabled||busy} onClick={()=>setShowSuggestions(v=>!v)}>Comandos <ChevronDown size={13}/></button>
        {showSuggestions&&<div className="cl-site-command-menu" role="group" aria-label="Comandos rápidos">{suggestions.map(item=><button key={item.label} type="button" disabled={disabled||busy} onClick={()=>choose(item)}>{item.label}</button>)}</div>}
      </div>:<div className="cl-site-command-suggestions" role="group" aria-label="Comandos rápidos">{suggestions.map(item=><button key={item.label} type="button" disabled={disabled||busy} onClick={()=>choose(item)}>{item.label}</button>)}</div>)}
      <form aria-busy={!!busy} onSubmit={event => { event.preventDefault(); if (value.trim() && !disabled && !busy) {setShowSuggestions(false);onSend();} }}>
        <input ref={input} aria-label="Comando para o estúdio" placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} disabled={disabled} />
        <button type="submit" disabled={!value.trim() || disabled || busy} aria-label="Enviar comando ao estúdio" title={busy?"Processando comando":"Enviar comando"}>{busy?<LoaderCircle size={19} className="animate-spin motion-reduce:animate-none"/>:<ArrowUp size={19}/>}</button>
      </form>
    </div>
  </div>;
}
