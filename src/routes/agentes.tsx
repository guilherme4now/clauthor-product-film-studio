import { createFileRoute, redirect } from '@tanstack/react-router';
import { teamDirectoryHref } from '@/lib/space/team-directory-links';

export const Route = createFileRoute('/agentes')({
  beforeLoad: () => { throw redirect({ href: teamDirectoryHref() }); },
});
