/** Stable deep links; identifiers do not grant access. */
export function teamDirectoryHref(teamId?: string | null, agentId?: string | null): string {
  const query = new URLSearchParams({ view: 'agents' });
  if (teamId) query.set('team', teamId);
  if (agentId) query.set('agent', agentId);
  return `/space?${query.toString()}`;
}
export type DirectoryAgent = { id: string; name: string; description: string; function: string };
