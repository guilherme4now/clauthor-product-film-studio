
import { BrainCircuit, Layers3, MessageSquareText, ShieldCheck, Radio, UsersRound, FolderOpen, BookOpen, History, Settings2, Menu } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const agentIcons: Record<string, LucideIcon> = {
  network: BrainCircuit,
  search: Layers3,
  document: MessageSquareText,
  shield: ShieldCheck,
};

export const navIcons: Record<string, LucideIcon> = {
  live: Radio,
  agents: UsersRound,
  projects: FolderOpen,
  knowledge: BookOpen,
  history: History,
  settings: Settings2,
};

export function NavIcon({ name, size = 16 }: { name: string; size?: number }) {
  const Icon = navIcons[name] ?? Radio;
  return <Icon size={size} strokeWidth={1.5} />;
}

export function AgentIcon({ name, size = 16, color }: { name: string; size?: number; color?: string }) {
  const Icon = agentIcons[name] ?? BrainCircuit;
  return <Icon size={size} strokeWidth={1.5} style={color ? { color } : undefined} />;
}

export { Menu };
