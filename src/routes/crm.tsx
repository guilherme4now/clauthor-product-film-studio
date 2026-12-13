import { createFileRoute } from '@tanstack/react-router';
import { AppShell } from '@/components/app-shell';
import { BusinessSuiteWorkspace } from '@/components/ecosystem/business-suite-workspace';

export const Route = createFileRoute('/crm')({
  ssr: false,
  component: CrmSuitePage,
});

function CrmSuitePage() {
  return (
    <AppShell>
      <BusinessSuiteWorkspace />
    </AppShell>
  );
}
