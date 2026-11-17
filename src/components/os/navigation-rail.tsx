
import { navItems } from '@/lib/orchestration-data';
import { NavIcon } from './icons';

export function NavigationRail({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <aside className={`nav-rail ${open ? 'open' : ''}`}>
      <div className="nav-rail-brand">
        <span className="nav-rail-brand-text">clauthor</span>
        <span className="nav-rail-brand-dot">.</span>
      </div>

      <div className="nav-rail-section-label">Workspace</div>
      <nav className="nav-rail-items">
        {navItems.map((item) => (
          <button
            key={item.label}
            className={`nav-rail-item ${item.active ? 'active' : ''}`}
            aria-current={item.active ? 'page' : undefined}
          >
            <NavIcon name={item.icon} size={16} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="nav-rail-footer">
        <span className="nav-rail-status-dot" />
        <span>System operational</span>
      </div>
    </aside>
  );
}
