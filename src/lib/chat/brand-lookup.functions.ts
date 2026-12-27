import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { checkSlidingRateLimit } from '@/lib/ai/usage-guard.server';
import { checkBrandDomains, checkSingleDomain } from '@/lib/brand-launch/domain-check.server';
import { isValidDomain } from '@/lib/brand-launch/domain-check';
import { trademarkSearchService } from '@/lib/brand-launch/trademark-service.server';
import { TRADEMARK_DISCLAIMER } from '@/lib/brand-launch/domain';

const schema = z.object({ kind: z.enum(['domain', 'inpi', 'both']), target: z.string().trim().min(2).max(120), domainTarget: z.string().trim().min(2).max(120).optional() });

async function domainReport(name: string) {
  const target = name.toLowerCase();
  if (target.includes('.') && !isValidDomain(target)) return 'Informe um domínio válido, como minhamarca.com.br.';
  const results = isValidDomain(target) ? [await checkSingleDomain(target)] : await checkBrandDomains(name);
  if (!results.length) return 'Informe um nome com pelo menos dois caracteres ou um domínio válido.';
  const lines = results.map(r => '- **' + r.domain + '**: ' + (r.status === 'available' ? 'Sem registro encontrado' : r.status === 'registered' ? 'Já registrado' : 'Não foi possível confirmar') + ' · ' + r.source);
  return ['### Consulta de domínio', ...lines, 'A disponibilidade é preliminar e pode mudar. Nenhum domínio foi registrado.'].join('\n');
}

async function inpiReport(target: string) {
  const report = await trademarkSearchService.analyzeNameLive({ nameOptionId: 'standalone', query: target.slice(0, 60), briefText: '' });
  if (!report.baseLoaded) return 'Não foi possível confirmar a consulta ao INPI. Fonte: ' + report.source + ' · ' + report.baseVersion + '. ' + TRADEMARK_DISCLAIMER;
  const lines = report.matches.slice(0, 8).map(m => '- ' + m.mark + (m.processNumber ? ' · Processo ' + m.processNumber : '') + (m.status ? ' · ' + m.status : '') + (m.niceClasses.length ? ' · Classes ' + m.niceClasses.join(', ') : ''));
  return ['### Consulta preliminar INPI: ' + report.query, 'Fonte: ' + report.source + ' · ' + report.baseVersion, 'Classes pesquisadas: ' + (report.classesSearched.join(', ') || 'não especificadas'), ...(lines.length ? lines : ['Nenhum resultado semelhante encontrado na base consultada. Isso não significa que a marca esteja livre.']), TRADEMARK_DISCLAIMER].join('\n');
}

/** Lookup only, without project creation, model calls or image credit reservation. */
export const runStandaloneBrandLookup = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => schema.parse(input))
  .handler(async ({ data, context }) => {
    if (!checkSlidingRateLimit('standalone-brand-lookup:' + context.userId, 4).allowed) {
      return { reply: 'Limite de consultas por minuto atingido. Aguarde um pouco antes de consultar novamente.' };
    }
    const reports: Promise<string>[] = [];
    if (data.kind !== 'inpi') reports.push(domainReport(data.domainTarget || data.target).catch(() => '### Domínio\nNão foi possível consultar a disponibilidade agora. Nenhum domínio foi registrado.'));
    if (data.kind !== 'domain') reports.push(inpiReport(data.target).catch(() => '### INPI\nNão foi possível consultar a base agora. ' + TRADEMARK_DISCLAIMER));
    return { reply: (await Promise.all(reports)).join('\n\n') };
  });
