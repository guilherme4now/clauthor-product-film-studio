# Auditoria do editor de sites — 31/12/2026

## Reprodução em produção

Em uma conta de teste, foi aberto o catálogo em /space?view=site-studio.
O nome exato "Lead Journey" não apareceu no catálogo nem nos modelos importados.
O Ledgerline foi localizado: textos em inglês, moeda GBP e duas páginas.
O comando "mudar cor para azul" retornou sucesso e atualizou a cor principal para
#2563eb. Não foi reproduzida a falha de envio desse comando específico na conta
de teste. A aba Imagens mostrou novamente a área do assistente de textos acima
dos controles de foto. O código limitava o upload a 1 MB.

## Alterações

- Janela de edição maior, prévia e edição separadas no celular, seleção visual,
  navegação explícita da prévia, paleta de cores e controles de texto e imagem.
- Comandos locais de cor/nome/texto, tradução, seleção de foto, criação de bloco
  e visibilidade/ordem de seções vizinhas. Pedidos não reconhecidos não mudam
  de ferramenta ou executam IA silenciosamente.
- Upload local de fotos até 20 MB, conforme decodificação do navegador;
  compressão proporcional, transparência para logos, orçamento de armazenamento
  do rascunho e erro específico. A foto é aplicada à página originalmente
  escolhida; imagens responsivas antigas não sobrescrevem a nova.
- Tradução dos textos editáveis por página mediante confirmação e revisão.
  Propostas em lotes completos; não se aplicam resultados parciais. Código e
  valores calculados por scripts permanecem controlados pelo modelo.
- Ledgerline, Atelier, Lantern e Locale: páginas em português do Brasil,
  exemplos de moeda em reais/faixas de preço, sem conversão cambial.
  Os exemplos comerciais, clientes e avaliações não devem ser tratados como
  informações reais. Os identificadores e posições dos campos existentes
  foram conferidos antes e depois das alterações.
- Seções do modelo ocultáveis/reordenáveis dentro do mesmo grupo;
  novas seções de texto/serviços/FAQ permanecem no fluxo existente.
  Persistência local, esquema da nuvem, renderização publicada e ZIP
  compartilham o mesmo rascunho.

## Limitações e homologação

O limite de 3 MB do rascunho publicado continua vigente. HEIC/HEIF depende
da capacidade do navegador; não há conversão de moeda comercial automática.
Modelos adicionais ainda podem conter texto estrangeiro; cada página pode
ser traduzida mediante uso de IA confirmado pelo usuário. A confirmação real
do consumo de IA, upload em dispositivos físicos, publicação e HTTPS com
domínio de cliente exigem homologação de produção. Não foi realizado pagamento,
registro de domínio ou consumo de créditos pagos nesta revisão.
