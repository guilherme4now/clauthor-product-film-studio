# Validação de compilação — 20/12/2026

## Referência preservada

O GitHub confirmou que `codex/launch-gallery-performance-20261220` aponta para
`2b5fc6ba436513276abd257e05daa4d3a07ce5e5`, já presente no histórico local.
Não houve troca de branch, merge, reconstrução de telas ou alteração de dados,
usuários, secrets, cobrança ou identidade visual.

## Diagnóstico

`WorkerBundleNotFoundError`, `_worker_bundle.json` e `missing_deployment` não
apareceram nos logs disponíveis desta execução. O erro remoto não foi reproduzido
e sua causa raiz não está confirmada. Não foi criado um manifesto fictício.

O projeto usa o configurador oficial do Lovable, que inclui TanStack Start e
Nitro e escolhe a saída de publicação. Nitro instalado: `3.0.260603-beta`;
configurador: `2.28.0`; Vite: `8.1.5`. A instalação congelada passou sem mudar o
lockfile. O aviso do servidor sobre a otimização para Vite `8.1.7` não impediu os
builds; não foi feita atualização especulativa de dependências.

## Proteção adicionada

- `nitro: true` exige que o empacotador do servidor esteja disponível, mantendo
  a seleção de preset e diretórios sob controle do configurador do Lovable.
- `bun run build` verifica, após o Vite, o `dist/nitro.json`, a existência e
  sintaxe da entrada real do servidor e os assets JavaScript do cliente.
- O verificador é exclusivo de compilação; não faz parte do Worker.

## Resultados

- `bun install --frozen-lockfile`: aprovado; nenhuma mudança no lockfile.
- `bun run build`: aprovado, incluindo cliente, SSR, Nitro Cloudflare e
  verificação final (`server/index.mjs`, 232 assets de cliente).
- `LOVABLE_NITRO_PRESET=lovable-fetch-bundle bun run build`: aprovado,
  incluindo o bundle único de execução e a mesma verificação final.
- Verificador sem saída de produção: rejeitou corretamente o build ausente.
- Última verificação automática disponível: `build OK` às 07:28:28 UTC.
- Testes: 17 aprovados, 1 falhou em 3 arquivos. Galeria: 8/8;
  links públicos: 4/4; caches: 5/6. A falha anterior às alterações de infraestrutura
  está em `performance-caches.test.ts:262`: esperava duas leituras do perfil,
  recebeu zero. Não foi alterada lógica financeira para fazer esse teste passar.
- Navegador, 1280×1800: `/album/pet#galeria` respondeu HTTP 200,
  título da galeria visível, sem `pageerror`. A captura ainda mostra as imagens
  carregando: não comprova conclusão da carga de imagens nem geração de álbum.

## Pendente

Não houve publicação remota nesta execução. A aprovação dos builds locais não
comprova que o pipeline publicou ou encontrou `_worker_bundle.json`.
Para fechar o incidente, é necessário obter o resultado de uma nova publicação
e, se o mesmo erro persistir, os logs dessa tentativa. A falha de teste financeiro
permanece registrada e fora do escopo de mudanças desta correção.