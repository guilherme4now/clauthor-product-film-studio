# Clauthor Mobile — teste interno

Cliente independente em React Native + Expo (Android e iOS), com interface inicial, compositor, atalhos, navegação e recuperação de conexão nativos. Os estúdios existentes são abertos no WebView restrito ao domínio HTTPS `clauthor.com`; o backend, os agentes, as permissões, o histórico e os créditos continuam sendo administrados pelo Clauthor web. O comando inicial usa uma ponte versionada para preencher, não enviar, o chat. Se a ponte ainda não estiver publicada, o cliente mantém o texto e oferece uma ação explícita para copiá-lo. Nenhuma geração ocorre ao selecionar um atalho ou preparar o rascunho.

## Desenvolvimento

Requer Node 22.13+ e npm. O lockfile é separado do Lovable.

```sh
cd mobile
npm ci
npm run check
npm start
```

- Android: Expo Go compatível com SDK 55 para avaliação inicial, ou `npm run android` com Android Studio e SDK.
- iPhone: Expo Go compatível com SDK 55, ou `npm run ios` em macOS com Xcode.
- `npm run bundle:android` e `npm run bundle:ios` exportam os bundles para validar o JavaScript de cada plataforma; não são APK nem IPA.

## Pacotes de teste

O workflow **Clauthor Mobile Preview** valida a aplicação isoladamente e tenta gerar um APK de teste Android. O APK utiliza a assinatura de desenvolvimento gerada pelo template; não é um AAB assinado para a loja. Não publicar esse pacote no Google Play nem distribuí-lo a clientes finais.

Com um projeto Expo/EAS vinculado à conta do proprietário:

```sh
cd mobile
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform ios --profile preview
```

O perfil iOS de teste físico requer conta Apple Developer, certificado, provisioning profile e registro dos dispositivos. Para simulador: `npx eas-cli build --platform ios --profile simulator`. Os identificadores `com.clauthor.app` são propostos; confirmar disponibilidade e titularidade antes de assinar. Não colocar credenciais nem arquivos de assinatura no Git. Não executar build de nuvem que gere cobrança sem autorização.

## Escopo / bloqueios de publicação

Esta é uma versão interna, não pronta para revisão das lojas.

- A interface nativa é o início, a composição do pedido, a navegação e os estados da conexão. Os estúdios continuam executados pelo site; seus recursos e responsividade devem ser homologados nos dispositivos reais. Login por e-mail e senha usa a sessão existente no WebView; testar login/logout, seleção de arquivos, downloads, histórico e retomada.
- A WebView não abre automaticamente autenticação externa, Pix externo ou links de terceiros. Login Google/Apple precisa de OAuth nativo via navegador do sistema com retorno seguro e validação da sessão; notificações push, biometria, integração nativa de câmera e compartilhamento de arquivos também exigem implementação e homologação.
- Antes de liberar compras digitais, adaptar a experiência web embutida e **o servidor** para a modalidade mobile: StoreKit / Google Play Billing quando exigidos, validação/estorno de recibos e creditação exatamente uma vez; não oferecer fluxo incompatível dentro do app. A navegação externa bloqueada da prévia não é um mecanismo suficiente de conformidade. Pix, Mercado Pago e as regras da versão web permanecem intactos. Usar conta de teste e não realizar pagamentos nem gerações reais na homologação.
- Fazer revisão de privacidade, exclusão de conta, acessibilidade, desempenho, segurança, metadados, e comprovar utilidade nativa suficiente para revisão. A App Store exige mais do que um site empacotado; não assumir aprovação.
- Ajustes futuros da IU web sincronizam via Lovable. Alterações nativas exigem novo build e, quando aplicável, nova submissão.

Referências: [Expo SDK](https://docs.expo.dev/versions/), [EAS distribuição interna](https://docs.expo.dev/build/internal-distribution/), [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Google Play payments policy](https://support.google.com/googleplay/android-developer/answer/10281818).
