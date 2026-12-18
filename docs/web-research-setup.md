# Pesquisa web do Clauthor — ativação BYOK

O assistente geral existente executa pesquisa básica e leitura de páginas públicas. Nenhuma API nova fica ativa sem credencial. A autenticação e a reserva de tokens do chat continuam no servidor.

1. Crie uma chave em https://app.tavily.com/ e configure o secret TAVILY_API_KEY no Lovable (ou utilize Admin → APIs → Tavily).
2. Opcionalmente, configure FIRECRAWL_API_KEY (https://www.firecrawl.dev/app/api-keys) para extração de páginas. Este adaptador usa chave própria; se optar pelo conector nativo do Lovable, configure-o no editor e utilize o gateway documentado pelo Lovable, em vez de duplicar a integração.
3. SERPER_API_KEY é reserva opcional.
4. No Admin, teste a conexão: a ação faz uma chamada real e pode consumir cota do respectivo provedor. Não cole chaves no chat, código ou Git.
5. No chat, peça “Pesquise tendências de marketing para pequenos negócios” ou “Leia https://example.com/”. Confira o conteúdo e as fontes exibidas.

Limites por mensagem: consulta básica (cinco resultados), Serper apenas se Tavily não retornar resultados, até duas páginas extraídas pela Firecrawl ou Tavily Extract, sem tentativas de extração adicionais. Sem navegador autônomo, login, coleta privada ou ações externas. Não há novo serviço, migração ou alteração de disponibilidade de produtos. Configure limites de gastos nos próprios provedores antes de lançamento. A validação real exige chaves e ambiente publicados.
