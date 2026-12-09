import { createFileRoute } from '@tanstack/react-router';
import { ProposalsWorkspace } from '@/components/proposals/proposals-workspace';

export const Route = createFileRoute('/propostas')({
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
