/**
 * OpenAPI 3.1 specification for the CLauthor Brand Launch Public API (/api/v1).
 * Served at GET /api/v1/openapi.json and rendered inside the product Settings tab.
 */

export const BRAND_LAUNCH_OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'CLauthor Brand Launch API',
    version: '1.0.0',
    description:
      'API pública versionada para criar marcas de ponta a ponta: geração de nomes, análise preliminar INPI (dados abertos), Brand DNA, identidade visual SVG, mockups, site por blocos e Brand Book.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'bl_live_...',
        description: 'Envie `Authorization: Bearer bl_live_...` ou header `X-API-Key`.',
      },
    },
  },
  security: [{ ApiKeyAuth: [] }],
  paths: {
    '/brand-runs': {
      post: {
        summary: 'Criar e iniciar uma execução de marca',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              example: {
                brief: 'Marca de roupas fitness femininas premium',
                locale: 'pt-BR',
                market: 'BR',
                style: ['forte', 'minimalista', 'premium'],
                checkTrademark: true,
                checkDomains: true,
                generateMockups: true,
                generateWebsite: true,
              },
            },
          },
        },
        responses: { '201': { description: 'Execução criada e processada até aprovação do nome.' } },
      },
    },
    '/brand-runs/{id}': {
      get: {
        summary: 'Consultar status real da execução, nomes gerados e relatórios',
        responses: { '200': { description: 'Dados da execução e opções de nomes.' } },
      },
    },
    '/brand-runs/{id}/regenerate-names': {
      post: {
        summary: 'Gerar novo lote de 10 nomes com refinamento opcional',
        responses: { '200': { description: 'Novos nomes adicionados.' } },
      },
    },
    '/brand-runs/{id}/approve-name': {
      post: {
        summary: 'Aprovar um nome de marca e disparar geração do Brand DNA',
        responses: { '200': { description: 'Nome aprovado.' } },
      },
    },
    '/brands/{id}': {
      get: {
        summary: 'Obter resumo completo do projeto de marca (DNA, identidade, mockups, site)',
        responses: { '200': { description: 'Projeto de marca.' } },
      },
    },
    '/brands/{id}/trademark-report': {
      get: {
        summary: 'Obter relatório preliminar de similaridade no INPI (com aviso legal obrigatório)',
        responses: { '200': { description: 'Relatórios preliminares INPI.' } },
      },
    },
    '/brands/{id}/generate-identity': {
      post: {
        summary: 'Gerar ou regenerar identidade visual vetorial em SVG',
        responses: { '200': { description: 'Identidade visual gerada.' } },
      },
    },
    '/brands/{id}/generate-mockups': {
      post: {
        summary: 'Gerar galeria de 8 mockups determinísticos',
        responses: { '200': { description: 'Mockups gerados.' } },
      },
    },
    '/brands/{id}/generate-website': {
      post: {
        summary: 'Gerar site por blocos reutilizáveis',
        responses: { '200': { description: 'Site gerado.' } },
      },
    },
    '/brands/{id}/publish': {
      post: {
        summary: 'Publicar o site em clauthor.com/site/<endereço>',
        responses: { '200': { description: 'Site publicado.' } },
      },
    },
    '/brands/{id}/assets': {
      get: {
        summary: 'Listar logos SVG e mockups da marca',
        responses: { '200': { description: 'Assets da marca.' } },
      },
    },
    '/brands/{id}/brand-book': {
      get: {
        summary: 'Obter o Manual da Marca (Brand Book) compilado em JSON',
        responses: { '200': { description: 'Brand Book.' } },
      },
    },
  },
} as const;
