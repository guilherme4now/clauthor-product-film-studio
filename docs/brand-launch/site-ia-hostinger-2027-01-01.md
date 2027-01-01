# Criação de sites com IA e publicação externa (homologação)

## Experiência de criação

- Criação com IA é uma ação explícita e autenticada, usa a reserva existente de chat; modelos editáveis continuam disponíveis sem gerar.
- A composição original é JSON validado: até quatro páginas, blocos com layout e fundo individual, textos, SEO e identidade da marca. Não é um executor de HTML/CSS/JS arbitrários.
- A referência por imagem é comprimida e enviada ao modelo multimodal; não é publicada automaticamente. A URL pública é lida para conteúdo textual por Firecrawl ou Tavily, se configurado. Nenhuma requisição direta do servidor a URLs de usuários. Se a leitura falhar, o projeto não é criado.
- Os blocos são editáveis na prévia, no editor (texto, composição, cor, imagem, reuso de arquivos de marca, posição e visibilidade) e por comandos de chat compatíveis.
- A prévia não é uma promessa de imagem gerada: fotografias devem ser adicionadas pelo usuário ou reutilizadas da marca.

## Integração Hostinger: configuração que falta em produção

A publicação automática inicialmente atende a estrutura autoral `personalizado-livre`, em uma hospedagem dedicada existente, com o acesso de publicação de domínio próprio já confirmado no Clauthor. A oferta básica de R$ 10, pagamentos, reembolsos e créditos não foram alterados. Modelos HTML de terceiros ou originais de catálogo continuam exportáveis em ZIP.

1. No hPanel, provisionar um site HTML dedicado **sem dados de outro cliente**. Confirmar o domínio exato, usuário de hospedagem, pasta efetiva do site (site_folder) e IPv4 real. Não vincular o site principal do Clauthor ou um site compartilhado.
2. No Lovable/Secrets, configurar **HOSTINGER_API_TOKEN** com a credencial autorizada do administrador (nunca no frontend, GitHub, chat ou logs).
3. Configurar **HOSTINGER_SITE_BINDINGS** como JSON de mapeamentos únicos. Exemplo ilustrativo, não usar os valores literalmente:

```json
[
  {
    "ownerId": "11111111-1111-4111-8111-111111111111",
    "runId": "22222222-2222-4222-8222-222222222222",
    "username": "u123456789",
    "hostname": "www.exemplo.com.br",
    "siteFolder": "domains/exemplo.com.br/public_html",
    "ipv4": "192.0.2.10"
  }
]
```

Os IDs são o proprietário e a execução reais do projeto publicado. A integração rejeita associações duplicadas ou diretórios sobrepostos. A API não provisiona planos, não registra domínios ou cobra hospedagem.

4. Publicar a revisão no endereço do Clauthor; abrir Publicar > Hostinger > Verificar integração. Preparar o TXT de propriedade. O titular cria o TXT e A no provedor DNS; não modificar registros MX, e-mails ou nameservers. Remover registros conflitantes quando autorizado. A verificação consulta DNS público; não presume propagação universal.
5. Confirmar a substituição de arquivos do destino dedicado; o servidor gera o ZIP a partir da última versão registrada, faz upload TUS e solicita deploy v2. O job é registrado; fila e execução não são sucesso. Conferir o resultado no hPanel; caso a resposta final não tenha sido registrada, conferir o hPanel antes de reenviar. Remover arquivos ZIP residuais usando o gerenciador da Hostinger se permanecerem na raiz.
6. Com TXT e A corretos e deploy concluído, solicitar SSL. Conferir o certificado informado pela Hostinger e, por fim, abrir a URL em navegador real. O status ativo informado pelo provedor não comprova por si só a abertura do site. A despublicação no Clauthor não remove a cópia externa; gerenciar acesso/validade/retirada na hospedagem.

Referências oficiais: https://github.com/hostinger/mcp/blob/main/skills/deploy-to-hosting/SKILL.md ; https://github.com/hostinger/api-python-sdk/blob/main/docs/HostingWebsitesApi.md ; https://github.com/hostinger/api-python-sdk/blob/main/docs/HostingSSLApi.md

## Homologação necessária

Testar geração com prompt, imagem e URL reais (sem repetir chamadas pagas), edição e troca de foto em Android e iPhone reais e desktop, recuperação de rascunho, publicação de nova versão, isolamento entre duas contas, registros DNS, job de deploy, certificado e abertura HTTPS no domínio. Não usar domínio ou credenciais de produção antes de essa configuração ser autorizada. A exportação HTML manual continua disponível.
