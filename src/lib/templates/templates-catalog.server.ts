import { createServiceClient, env } from '@/lib/backend/clients.server';
import {
  TEMPLATES_STORAGE_BUCKET_DEFAULT,
  findTemplateByCollectionId,
  normalizeTemplateStoragePath,
  type TemplateCatalogItem,
} from './templates-catalog';

const SIGNED_DOWNLOAD_TTL_SECONDS = 60 * 15; // 15 minutes

export function resolveTemplatesStorageBucket(): string {
  return env('TEMPLATES_STORAGE_BUCKET')?.trim() || TEMPLATES_STORAGE_BUCKET_DEFAULT;
}

export interface StorageSigner {
  createSignedUrl(
    bucket: string,
    path: string,
    expiresInSeconds: number,
    options?: { download?: string | boolean },
  ): Promise<{ signedUrl: string | null; errorMessage?: string }>;
}

const defaultSupabaseSigner: StorageSigner = {
  async createSignedUrl(bucket, path, expiresInSeconds, options) {
    const admin = createServiceClient();
    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUrl(path, expiresInSeconds, options);
    if (error || !data?.signedUrl) {
      return {
        signedUrl: null,
        errorMessage: error?.message || 'Arquivo não encontrado no Storage.',
      };
    }
    return { signedUrl: data.signedUrl };
  },
};

export type TemplateDownloadResult =
  | {
      ok: true;
      downloadUrl: string;
      filename: string;
      bucket: string;
      objectPath: string;
      expiresInSeconds: number;
      template: Pick<
        TemplateCatalogItem,
        'collection_id' | 'name' | 'license' | 'attribution_required' | 'required_attribution'
      >;
    }
  | {
      ok: false;
      code: 'not_found' | 'storage_not_configured' | 'not_uploaded';
      message: string;
      bucket: string;
      objectPath?: string;
    };

/**
 * Generates a real signed download URL from the project's Supabase Storage
 * for the exact `archive_path` registered in `catalogo-templates.json`.
 * Never invents URLs or falls back to Git paths.
 */
export async function resolveTemplateDownloadUrlServer(
  collectionId: string,
  opts?: { bucket?: string; signer?: StorageSigner },
): Promise<TemplateDownloadResult> {
  const bucket = opts?.bucket ?? resolveTemplatesStorageBucket();
  const template = findTemplateByCollectionId(collectionId);
  if (!template) {
    return {
      ok: false,
      code: 'not_found',
      bucket,
      message: 'Template não encontrado no catálogo.',
    };
  }

  const objectPath = normalizeTemplateStoragePath(template.archive_path);
  const filename = `${template.collection_id}.zip`;

  if (!opts?.signer && (!env('SUPABASE_URL') || !env('SUPABASE_SERVICE_ROLE_KEY'))) {
    return {
      ok: false,
      code: 'storage_not_configured',
      bucket,
      objectPath,
      message: `Supabase Storage não configurado neste ambiente. Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY e envie o arquivo para o bucket "${bucket}" em "${objectPath}".`,
    };
  }

  const signer = opts?.signer ?? defaultSupabaseSigner;
  try {
    const { signedUrl, errorMessage } = await signer.createSignedUrl(
      bucket,
      objectPath,
      SIGNED_DOWNLOAD_TTL_SECONDS,
      { download: filename },
    );

    if (!signedUrl) {
      const isMissing = /not found|bucket|object/i.test(errorMessage ?? '');
      return {
        ok: false,
        code: 'not_uploaded',
        bucket,
        objectPath,
        message: isMissing
          ? `O pacote ZIP ainda não foi enviado ao bucket "${bucket}" no Supabase Storage (caminho esperado: ${objectPath}).`
          : `Não foi possível gerar o link de download no Supabase Storage (${errorMessage ?? 'erro desconhecido'}).`,
      };
    }

    return {
      ok: true,
      downloadUrl: signedUrl,
      filename,
      bucket,
      objectPath,
      expiresInSeconds: SIGNED_DOWNLOAD_TTL_SECONDS,
      template: {
        collection_id: template.collection_id,
        name: template.name,
        license: template.license,
        attribution_required: template.attribution_required,
        required_attribution: template.required_attribution,
      },
    };
  } catch (err) {
    return {
      ok: false,
      code: 'storage_not_configured',
      bucket,
      objectPath,
      message:
        err instanceof Error
          ? `Falha ao conectar ao Supabase Storage: ${err.message}`
          : 'Falha ao conectar ao Supabase Storage.',
    };
  }
}
