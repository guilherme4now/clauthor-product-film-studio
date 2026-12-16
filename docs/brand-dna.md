# Brand DNA — Entidade Persistente e Versionada

## 1. Papel no Sistema

O **Brand DNA** (`src/lib/brand-launch/brand-dna.ts`) é a fonte única de verdade da identidade de cada marca. Toda geração posterior — símbolos de logo, 11 aplicações, 15 artes sociais, legendas, calendário editorial, mockups e verificação de consistência — consulta obrigatoriamente o Brand DNA ativo antes de executar.

## 2. Estrutura Mínima (Schema)

```json
{
  "brandName": "Atelier Aura",
  "segment": "Beleza & Estética",
  "audience": "Mulheres 28-48 buscando autocuidado editorial",
  "positioning": "Beleza limpa e atendimento personalizado de alto padrão",
  "values": ["Autenticidade", "Precisão", "Cuidado"],
  "personality": ["Sofisticada", "Acolhedora", "Editorial"],
  "keywords": ["editorial", "pele natural", "ritual"],
  "toneOfVoice": ["premium", "próximo"],
  "colors": {
    "primary": "#1C1917",
    "secondary": ["#C9A96E", "#E7DFD5"],
    "background": "#FAF6F0",
    "text": "#1C1917",
    "forbidden": ["#FF00FF"]
  },
  "typography": {
    "heading": "Playfair Display",
    "body": "Inter",
    "accent": "Cormorant Garamond"
  },
  "logoRules": {},
  "visualStyle": {},
  "socialRules": {},
  "approvedReferences": [],
  "approvedAssets": []
}
```

Campos legados (`palette`, `style`, `archetype`, `pillars`, `voice`, `visualDirection`) permanecem sincronizados por `normalizeBrandDna(...)` para compatibilidade retroativa com Brand Book, Website Builder e Mockups existentes.

## 3. Versionamento e Restauração

- Cada alteração no Brand DNA gera um snapshot imutável (`BrandDnaVersionRecord`) com `version`, `createdAt`, `reason` e `snapshot`.
- A restauração (`restoreBrandDnaVersion`) **nunca apaga o histórico**: cria uma nova versão (`vN+1`) com o conteúdo restaurado e motivo explícito (`Restaurado da versão vX`).
- Disponível na aba **DNA da marca** (`src/components/brand-launch/brand-dna-tab.tsx`) via `listBrandDnaVersionsFn` e `restoreBrandDnaVersionFn`.

## 4. Verificador de Consistência (`brand-consistency-checker.ts`)

Avalia automaticamente qualquer peça contra o Brand DNA em **11 critérios** (score `0–100`):
1. Cores aprovadas; 2. Fontes aprovadas; 3. Logo presente/regras; 4. Contraste WCAG AA (`>= 4.5:1`); 5. Legibilidade; 6. Composição; 7. Aderência à direção visual; 8. Formato suportado (`1:1`, `4:5`, `9:16`); 9. Ausência de elementos/palavras/cores proibidas; 10. Limite de texto por arte; 11. Risco de cópia literal de referência (sobreposição de trigramas).
