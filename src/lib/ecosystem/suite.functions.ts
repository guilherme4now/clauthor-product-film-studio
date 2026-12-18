import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireFullWorkspaceAuth } from '@/lib/auth/full-workspace-middleware';
import {
  CRM_STAGES,
  createCrmLead,
  createErpTransaction,
  deleteCrmLead,
  deleteErpTransaction,
  getBusinessSuiteSnapshot,
  toggleErpTransactionStatus,
  updateCrmLead,
} from './suite.server';

export const getBusinessSuiteFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .handler(async ({ context }) => {
    return await getBusinessSuiteSnapshot(context.userId);
  });

export const createCrmLeadFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        brandName: z.string().trim().min(1).max(80).default('Minha Marca'),
        name: z.string().trim().min(2, 'Informe o nome do lead.').max(120),
        contact: z.string().trim().min(3, 'Informe WhatsApp ou e-mail.').max(140),
        message: z.string().trim().max(600).optional(),
        estimatedValue: z.number().min(0).max(10_000_000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const lead = await createCrmLead(context.userId, { ...data, source: 'manual' });
    return { lead, snapshot: await getBusinessSuiteSnapshot(context.userId) };
  });

export const updateCrmLeadFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        leadId: z.string().uuid(),
        stage: z.enum(CRM_STAGES).optional(),
        estimatedValue: z.number().min(0).max(10_000_000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const res = await updateCrmLead(context.userId, data.leadId, {
      stage: data.stage,
      estimatedValue: data.estimatedValue,
    });
    if (!res.lead) throw new Error('Lead não encontrado.');
    return { ...res, snapshot: await getBusinessSuiteSnapshot(context.userId) };
  });

export const deleteCrmLeadFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ leadId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await deleteCrmLead(context.userId, data.leadId);
    return await getBusinessSuiteSnapshot(context.userId);
  });

export const createErpTransactionFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        kind: z.enum(['receita', 'despesa']),
        title: z.string().trim().min(2, 'Informe a descrição.').max(140),
        category: z.string().trim().max(60).optional(),
        amount: z.number().positive('Informe um valor maior que zero.').max(100_000_000),
        status: z.enum(['pago', 'pendente']).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const tx = await createErpTransaction(context.userId, data);
    return { tx, snapshot: await getBusinessSuiteSnapshot(context.userId) };
  });

export const toggleErpStatusFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ txId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await toggleErpTransactionStatus(context.userId, data.txId);
    return await getBusinessSuiteSnapshot(context.userId);
  });

export const deleteErpTransactionFn = createServerFn({ method: 'POST' })
  .middleware([requireFullWorkspaceAuth])
  .inputValidator((input: unknown) => z.object({ txId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await deleteErpTransaction(context.userId, data.txId);
    return await getBusinessSuiteSnapshot(context.userId);
  });

