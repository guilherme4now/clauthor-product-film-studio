import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, BackHandler, Image, Keyboard, KeyboardAvoidingView, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent, WebViewNavigation } from 'react-native-webview';
import {
  createDraftInjection, isTrustedWorkspaceUrl, isWorkspaceMessageUrl, MAX_DRAFT_LENGTH,
  navigateWorkspaceInjection, parseWorkspaceMessage, WORKSPACES, workspaceUrl, workspaceKeyForUrl,
  type NativeDraft, type WorkspaceKey,
} from './src/workspace';

type Glyph = React.ComponentProps<typeof Feather>['name'];
type Tile = { key: WorkspaceKey; title: string; icon: Glyph; note: string };
const TILES: readonly Tile[] = [
  { key: 'brand', title: 'Criar marca', icon: 'pen-tool', note: 'Nome, logo e identidade' },
  { key: 'posts', title: '15 postagens', icon: 'grid', note: 'Artes para redes sociais' },
  { key: 'influencer', title: 'Influencer IA', icon: 'user', note: 'Personagens e campanhas' },
  { key: 'site', title: 'Criar site', icon: 'globe', note: 'Seu negócio online' },
  { key: 'photos', title: 'Estúdio de fotos', icon: 'camera', note: 'Fotos e álbuns' },
  { key: 'videos', title: 'Criar vídeos', icon: 'video', note: 'Anúncios e conteúdo' },
];
const NAV: readonly { key: 'home' | 'chat' | 'projects' | 'account'; label: string; icon: Glyph }[] = [
  { key: 'home', label: 'Início', icon: 'home' },
  { key: 'chat', label: 'Chat', icon: 'message-circle' },
  { key: 'projects', label: 'Projetos', icon: 'folder' },
  { key: 'account', label: 'Conta', icon: 'user' },
];
const colors = { background: '#0B0C10', panel: '#14161C', border: '#252830', text: '#F5F6F8', muted: '#9DA2AE', red: '#FF514D' };

function IconButton({ icon, label, onPress }: { icon: Glyph; label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress}
    style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}><Feather name={icon} size={21} color={colors.text} /></Pressable>;
}

export default function App() {
  return <SafeAreaProvider><StatusBar style="light" /><ClauthorApp /></SafeAreaProvider>;
}

function ClauthorApp() {
  const { width } = useWindowDimensions();
  const [nativeHome, setNativeHome] = useState(true);
  const [workspace, setWorkspace] = useState<WorkspaceKey>('chat');
  const [webMounted, setWebMounted] = useState(false);
  const [webUri, setWebUri] = useState(workspaceUrl('chat'));
  const [currentUrl, setCurrentUrl] = useState(workspaceUrl('chat'));
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [draft, setDraft] = useState('');
  const [pendingDraft, setPendingDraft] = useState<NativeDraft | null>(null);
  const [handoff, setHandoff] = useState<'waiting' | 'occupied' | 'retry' | null>(null);
  const [notice, setNotice] = useState('');
  const sequence = useRef(0);
  const web = useRef<WebView>(null);
  // Changing tabs does not destroy the live WebView or its authenticated session.
  const source = useMemo(() => ({ uri: webUri }), [webUri]);

  const openWorkspace = useCallback((key: WorkspaceKey) => {
    Keyboard.dismiss();
    const target = workspaceUrl(key);
    setNativeHome(false);
    setWorkspace(key);
    setWebMounted(true);
    setFailed(false);
    setBlocked(false);
    setNotice('');
    if (target !== webUri) {
      setLoading(true);
      setWebUri(target);
      setCanGoBack(false);
    } else if (failed && webMounted) {
      setLoading(true);
      web.current?.reload();
    } else if (webMounted && currentUrl !== target && isTrustedWorkspaceUrl(currentUrl)) {
      web.current?.injectJavaScript(navigateWorkspaceInjection(key));
    }
  }, [currentUrl, webMounted, webUri, failed]);

  const goHome = useCallback(() => { Keyboard.dismiss(); setNativeHome(true); setBlocked(false); }, []);
  const goBack = useCallback(() => {
    if (!failed && canGoBack && web.current) web.current.goBack();
    else goHome();
  }, [canGoBack, failed, goHome]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (nativeHome) return false;
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [goBack, nativeHome]);

  // The native composer transfers text only. The customer still reviews and taps
  // the Clauthor chat's existing Send button, and server approval/credit rules remain unchanged.
  const startDraft = () => {
    const text = draft.trim();
    if (text.length < 2 || text.length > MAX_DRAFT_LENGTH) return;
    const id = `native_${Date.now()}_${++sequence.current}`;
    setPendingDraft({ id, text });
    setHandoff('waiting');
    openWorkspace('chat');
  };
  const injectDraft = useCallback((value: NativeDraft) => {
    if (workspace === 'chat' && !nativeHome && isWorkspaceMessageUrl(currentUrl)) {
      web.current?.injectJavaScript(createDraftInjection(value));
    }
  }, [currentUrl, workspace, nativeHome]);
  useEffect(() => {
    if (!pendingDraft || handoff !== 'waiting' || nativeHome || workspace !== 'chat') return;
    let attempts = 0;
    const timer = setInterval(() => {
      // Bounded retries are safe: the browser bridge deduplicates by draft ID and never sends to AI.
      if (++attempts > 16) { clearInterval(timer); setHandoff('retry'); return; }
      injectDraft(pendingDraft);
    }, 650);
    return () => clearInterval(timer);
  }, [pendingDraft, handoff, nativeHome, workspace, injectDraft]);

  const receiveMessage = useCallback((event: WebViewMessageEvent) => {
    const message = parseWorkspaceMessage(event.nativeEvent.data, event.nativeEvent.url);
    if (!message || !pendingDraft || nativeHome || workspace !== 'chat') return;
    if (message.type === 'clauthor:ready') {
      if (handoff === 'waiting') web.current?.injectJavaScript(createDraftInjection(pendingDraft));
      return;
    }
    if (message.id !== pendingDraft.id) return;
    if (message.status === 'accepted') {
      setDraft(previous => previous.trim() === pendingDraft.text ? '' : previous);
      setPendingDraft(null);
      setHandoff(null);
    } else if (message.status === 'occupied') setHandoff('occupied');
    // Unavailable is transient while the page is loading or chat is busy.
  }, [handoff, pendingDraft, nativeHome, workspace]);

  const copyDraft = async () => {
    if (!pendingDraft) return;
    try {
      await Clipboard.setStringAsync(pendingDraft.text);
      setNotice('Texto copiado. Cole no chat quando estiver pronto.');
    } catch {
      setNotice('Não foi possível copiar. Volte ao início para recuperar o texto.');
    }
  };

  const handleNavigation = useCallback((navigation: WebViewNavigation) => {
    if (isTrustedWorkspaceUrl(navigation.url)) {
      setCurrentUrl(navigation.url);
      setCanGoBack(navigation.canGoBack);
      const key = workspaceKeyForUrl(navigation.url);
      if (key && !navigation.loading) setWorkspace(key);
    }
  }, []);
  const allowNavigation = useCallback((request: { url: string; isTopFrame?: boolean }) => {
    if (request.url === 'about:blank' && request.isTopFrame === false) return true;
    if (isTrustedWorkspaceUrl(request.url)) return true;
    // External logins, checkout providers and unknown URLs must not inherit the app's web context.
    // The internal preview does not include native OAuth or StoreKit/Play Billing yet.
    if (request.isTopFrame !== false) setBlocked(true);
    return false;
  }, []);
  const retryWeb = () => {
    setFailed(false);
    setLoading(true);
    setBlocked(false);
    web.current?.reload();
  };
  const navActive = nativeHome ? 'home' : workspace === 'projects' || workspace === 'account' ? workspace : 'chat';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        {nativeHome ? <View style={styles.brand}><Image source={require('./assets/icon.png')} style={styles.mark} /><Text style={styles.brandText}>Clauthor<Text style={styles.dot}>.</Text></Text></View>
          : <View style={styles.brand}><IconButton icon="chevron-left" label="Voltar" onPress={goBack} /><Text style={styles.workspaceTitle} numberOfLines={1}>{WORKSPACES[workspace].title}</Text></View>}
        {nativeHome
          ? <IconButton icon="user" label="Minha conta" onPress={() => openWorkspace('account')} />
          : <IconButton icon="home" label="Início do aplicativo" onPress={goHome} />}
      </View>
      <View style={styles.body}>
        {nativeHome && <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.homeContent, { paddingHorizontal: width < 360 ? 14 : 22 }]}>
            <View style={styles.homeInner}>
              <Text style={styles.previewNotice}>Prévia interna · não realize pagamentos</Text>
              <Text style={styles.heroTitle}>O que vamos{ '\n'}criar hoje?</Text>
              <View style={styles.composer}>
                <TextInput accessibilityLabel="Descreva o seu pedido" value={draft} onChangeText={setDraft}
                  maxLength={MAX_DRAFT_LENGTH} multiline placeholder="Crie uma marca para meu restaurante árabe…"
                  placeholderTextColor="#777D8A" style={styles.composerInput} textAlignVertical="top" />
                <View style={styles.composerBottom}>
                  <Text style={styles.composerHint}>Revise antes de enviar.</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Preparar pedido no chat" disabled={draft.trim().length < 2}
                    onPress={startDraft} style={({ pressed }) => [styles.submit, draft.trim().length < 2 && styles.disabled, pressed && styles.pressed]}>
                    <Feather name="arrow-up" size={19} color="#101115" />
                  </Pressable>
                </View>
              </View>
              <Text style={styles.sectionTitle}>Criar</Text>
              <View style={styles.tiles}>
                {TILES.map((tile) => <Pressable key={tile.key} accessibilityRole="button" accessibilityLabel={tile.title}
                  onPress={() => openWorkspace(tile.key)} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
                  <View style={styles.tileIcon}><Feather name={tile.icon} color={colors.text} size={23} /></View>
                  <Text style={styles.tileTitle}>{tile.title}</Text><Text style={styles.tileNote}>{tile.note}</Text>
                  <Feather style={styles.tileArrow} name="arrow-up-right" size={15} color="#707786" />
                </Pressable>)}
              </View>
              {webMounted && <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setNativeHome(false); }}
                style={({ pressed }) => [styles.continue, pressed && styles.pressed]}>
                <Feather name="corner-up-right" color={colors.text} size={19} /><Text style={styles.continueText}>Continuar de onde parei</Text><Feather name="chevron-right" color={colors.muted} size={18} />
              </Pressable>}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>}
        {webMounted && <View style={[styles.webContainer, nativeHome && styles.hidden]} pointerEvents={nativeHome ? 'none' : 'auto'} importantForAccessibility={nativeHome ? 'no-hide-descendants' : 'auto'}>
          {workspace === 'chat' && handoff && pendingDraft && <View style={styles.banner}>
            <Text style={styles.bannerText}>{handoff === 'waiting' ? 'Preparando seu pedido no chat…' : handoff === 'occupied' ? 'O chat já tem um texto em edição. Seu pedido foi preservado.' : 'O chat ainda não recebeu o pedido. Você pode tentar novamente.'}</Text>
            {handoff !== 'waiting' && <View style={styles.bannerActions}>
              <Pressable accessibilityRole="button" onPress={() => setHandoff('waiting')} style={styles.outlineButton}><Text style={styles.buttonText}>Tentar novamente</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={copyDraft} style={styles.outlineButton}><Text style={styles.buttonText}>Copiar texto</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={goHome} style={styles.outlineButton}><Text style={styles.buttonText}>Voltar</Text></Pressable>
            </View>}
          </View>}
          {notice ? <View style={styles.banner}><Text style={styles.bannerText}>{notice}</Text></View> : null}
          {blocked && <View style={styles.banner}>
            <Text style={styles.bannerText}>Este link usa um serviço externo. Nesta versão de teste, entre com e-mail e senha; pagamentos e login social precisam de integração nativa.</Text>
            <Pressable accessibilityRole="button" onPress={() => setBlocked(false)} style={styles.outlineButton}><Text style={styles.buttonText}>Entendi</Text></Pressable>
          </View>}
          <WebView ref={web} source={source} style={styles.webview} containerStyle={styles.body}
            originWhitelist={['*']} onShouldStartLoadWithRequest={allowNavigation}
            onNavigationStateChange={handleNavigation} onMessage={receiveMessage}
            onOpenWindow={event => {
              const target = event.nativeEvent.targetUrl;
              if (isTrustedWorkspaceUrl(target)) setWebUri(target);
              else setBlocked(true);
            }}
            onLoadStart={() => { setLoading(true); setFailed(false); }}
            onLoadEnd={() => { setLoading(false); }}
            onError={() => { setFailed(true); setLoading(false); }}
            onHttpError={event => { if (event.nativeEvent.url === currentUrl || event.nativeEvent.url === webUri) { setFailed(true); setLoading(false); } }}
            javaScriptEnabled domStorageEnabled sharedCookiesEnabled={Platform.OS === 'ios'}
            thirdPartyCookiesEnabled={false} mixedContentMode="never"
            allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
            setSupportMultipleWindows={true} javaScriptCanOpenWindowsAutomatically={false}
            allowsBackForwardNavigationGestures allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction
          />
          {loading && !failed && <View pointerEvents="none" style={styles.loading}><ActivityIndicator color={colors.text} size="small" /><Text style={styles.loadingText}>Carregando</Text></View>}
          {failed && <View style={styles.errorOverlay}>
            <Feather name="wifi-off" color={colors.muted} size={32} />
            <Text style={styles.errorTitle}>Não foi possível conectar</Text><Text style={styles.errorText}>Verifique a internet e tente novamente. Seu pedido permanece no aplicativo.</Text>
            <Pressable accessibilityRole="button" onPress={retryWeb} style={styles.primaryButton}><Text style={styles.primaryText}>Tentar novamente</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={goHome} style={styles.outlineButton}><Text style={styles.buttonText}>Voltar ao início</Text></Pressable>
          </View>}
        </View>}
      </View>
      <View style={styles.nav}>
        {NAV.map(tab => {
          const active = navActive === tab.key;
          return <Pressable key={tab.key} accessibilityRole="tab" accessibilityState={{selected: active}} accessibilityLabel={tab.label}
            onPress={() => tab.key === 'home' ? goHome() : openWorkspace(tab.key)}
            style={({ pressed }) => [styles.navItem, pressed && styles.pressed]}>
            <Feather name={tab.icon} size={22} color={active ? colors.text : '#868B98'} />
            <Text style={[styles.navLabel, active && styles.navActive]}>{tab.label}</Text>
            <View style={[styles.navLine, active && styles.navLineActive]} />
          </Pressable>;
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, minHeight: 0 },
  header: { height: 59, paddingHorizontal: 17, borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  mark: { width: 37, height: 37, borderRadius: 11 },
  brandText: { fontSize: 24, fontWeight: '800', letterSpacing: -1.1, color: colors.text },
  dot: { color: colors.red },
  workspaceTitle: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  iconButton: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  homeContent: { paddingTop: 28, paddingBottom: 22, alignItems: 'center' },
  homeInner: { width: '100%', maxWidth: 620 },
  previewNotice: { color: colors.muted, fontSize: 11, lineHeight: 16, marginBottom: 2 },
  heroTitle: { fontSize: 38, lineHeight: 43, fontWeight: '800', color: colors.text, letterSpacing: -1.7, marginTop: 8, marginBottom: 23 },
  composer: { borderWidth: 1, borderColor: '#373B46', borderRadius: 23, backgroundColor: '#171922', padding: 15, marginBottom: 27 },
  composerInput: { minHeight: 77, maxHeight: 145, fontSize: 16, lineHeight: 23, color: colors.text, padding: 0 },
  composerBottom: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  composerHint: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  submit: { height: 46, width: 46, backgroundColor: '#F7F8FA', borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.38 },
  sectionTitle: { color: colors.text, fontSize: 19, fontWeight: '700', marginBottom: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  tile: { flexBasis: '47%', flexGrow: 1, minHeight: 123, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: 19, padding: 14 },
  tileIcon: { width: 40, height: 40, backgroundColor: '#242731', borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  tileNote: { fontSize: 11, lineHeight: 16, color: colors.muted, marginTop: 5 },
  tileArrow: { position: 'absolute', top: 15, right: 12 },
  continue: { marginTop: 16, padding: 15, borderWidth: 1, borderColor: colors.border, borderRadius: 16, minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 12 },
  continueText: { color: colors.text, fontWeight: '600', flex: 1 },
  pressed: { opacity: 0.68 },
  webContainer: { flex: 1, minHeight: 0, backgroundColor: colors.background },
  hidden: { display: 'none' },
  webview: { flex: 1, backgroundColor: colors.background },
  loading: { position: 'absolute', top: 7, alignSelf: 'center', borderRadius: 20, backgroundColor: '#171922', paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', gap: 8, alignItems: 'center' },
  loadingText: { color: colors.text, fontSize: 12 },
  banner: { backgroundColor: '#242731', padding: 12, gap: 9 },
  bannerText: { color: colors.text, fontSize: 13, lineHeight: 18 },
  bannerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  outlineButton: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: '#505461', paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.text, fontWeight: '600', fontSize: 12 },
  errorOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  errorTitle: { color: colors.text, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  errorText: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 21 },
  primaryButton: { backgroundColor: '#F6F7FA', minHeight: 48, paddingHorizontal: 24, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#101115', fontWeight: '700' },
  nav: { flexDirection: 'row', borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.background, paddingTop: 9, paddingBottom: 3, minHeight: 62 },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 49, gap: 4 },
  navLabel: { fontSize: 11, color: colors.muted, fontWeight: '500' },
  navActive: { color: colors.text, fontWeight: '700' },
  navLine: { height: 3, width: 14, borderRadius: 2 },
  navLineActive: { backgroundColor: colors.red }
});
