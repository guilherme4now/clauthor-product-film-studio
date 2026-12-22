import { createFileRoute, redirect } from '@tanstack/react-router';
import { getModuleVisibility } from '@/lib/space/module-visibility.functions';
import { ProposalsWorkspace } from '@/components/proposals/proposals-workspace';

export const Route = createFileRoute('/propostas')({
  beforeLoad: async () => {
    const visible = await getModuleVisibility().then((flags) => flags['propostas']).catch(() => false);
    if (!visible) throw redirect({ href: '/space?view=home' });
  },
  head: () => ({
    meta: [
      { title: 'Propostas e Contratos — CLauthor' },
      {
        name: 'description',
        content:
          'Crie propostas comerciais ou contratos diretos com IA, rubrica, letra cursiva, assinatura eletrônica SHA-256 e pagamento direto.',
      },
    ],
  }),
  component: PropostasPage,
});

function PropostasPage() {
  return <ProposalsWorkspace embedded={false} />;
}
