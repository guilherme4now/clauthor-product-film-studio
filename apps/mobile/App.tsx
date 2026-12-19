import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import * as Sharing from 'expo-sharing';
import { accountClient, readMyPhotos } from './src/account';
import { references, type Reference } from './src/references';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

function Action({ label, onPress, disabled = false, secondary = false }: {label: string; onPress: () => void; disabled?: boolean; secondary?: boolean}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.action, secondary && s.secondary, (disabled || pressed) && {opacity: 0.5}]}>
    <Text style={[s.actionText, secondary && {color: '#252525'}]}>{label}</Text>
  </Pressable>;
}

function Studio() {
  const [selected, setSelected] = useState<Reference | null>(null);
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [showAccount, setShowAccount] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [photos, setPhotos] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [ask, setAsk] = useState('');
  const scroll = useRef<ScrollView>(null);
  const pickLock = useRef(false);
  const authLock = useRef(false);

  function select(item: Reference) {
    setSelected(item); setStatus('');
    // The customer's reference photo remains local and can be reused or changed.
    setTimeout(() => scroll.current?.scrollToEnd({animated: true}), 60);
  }
  function submitChat() {
    const msg = ask.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (!msg.trim()) return;
    const id = /pet|gat[oa]|cachorr|cao/.test(msg) ? 'pet' : /bebe|crianca/.test(msg) ? 'bebe' : /casal|familia/.test(msg) ? 'familia' : /produto|loja|marca|natal/.test(msg) ? 'produto' : null;
    const ref = references.find(item => item.id === id);
    if (ref) select(ref); else setStatus('Escolha Pets, Bebê, Casal ou Produtos para começar.');
    setAsk('');
  }
  async function pick(camera: boolean) {
    if (pickLock.current) return;
    pickLock.current = true; setPhotoBusy(true); setStatus('');
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setStatus('Permissão da câmera não concedida. Você também pode escolher uma foto da galeria.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsMultipleSelection: false, quality: 0.9, exif: false };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets[0]) setPhoto(result.assets[0]);
    } catch { setStatus('Não foi possível abrir a foto. Tente novamente.'); }
    finally { pickLock.current = false; setPhotoBusy(false); }
  }
  async function sharePhoto() {
    if (!photo) return;
    try {
      if (!await Sharing.isAvailableAsync()) { setStatus('Compartilhamento não disponível neste aparelho.'); return; }
      // User-initiated share of the selected local original only, not a generated image.
      await Sharing.shareAsync(photo.uri, { mimeType: photo.mimeType, dialogTitle: 'Compartilhar foto original' });
    } catch { setStatus('Não foi possível compartilhar esta foto.'); }
  }
  async function notifyTest() {
    try {
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('clauthor-test', {name: 'Teste Clauthor', importance: Notifications.AndroidImportance.DEFAULT});
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted) { setStatus('Notificações não autorizadas.'); return; }
      await Notifications.scheduleNotificationAsync({content: {title: 'Clauthor', body: 'Notificação local de teste. Nenhum álbum foi gerado.'}, trigger: null});
      setStatus('Notificação de teste solicitada.');
    } catch { setStatus('Notificação indisponível neste aparelho.'); }
  }
  async function login() {
    if (!accountClient || !email.trim() || !password || authLock.current) return;
    authLock.current = true; setBusy(true); setPhotos(null); setStatus('');
    try {
      const { error } = await accountClient.auth.signInWithPassword({email: email.trim(), password});
      if (error) { setStatus('Não foi possível entrar. Confira suas credenciais de teste.'); return; }
      setSignedIn(true); setPassword('');
      try { setPhotos(await readMyPhotos()); }
      catch { setStatus('Conta autenticada; não foi possível consultar o saldo.'); }
    } catch { setStatus('Falha de conexão. Tente novamente.'); }
    finally { authLock.current = false; setBusy(false); setPassword(''); }
  }
  async function refresh() {
    if (authLock.current) return;
    authLock.current = true; setBusy(true); setPhotos(null);
    try { setPhotos(await readMyPhotos()); setStatus('Saldo consultado no backend de teste.'); }
    catch { setStatus('Não foi possível consultar o saldo. Entre novamente se necessário.'); }
    finally { authLock.current = false; setBusy(false); }
  }
  async function logout() {
    if (authLock.current) return;
    authLock.current = true; setBusy(true);
    try {
      const result = await accountClient?.auth.signOut({scope: 'local'});
      if (result?.error) { setStatus('Não foi possível encerrar a sessão. Tente novamente.'); return; }
      setSignedIn(false); setPhotos(null); setEmail(''); setPassword(''); setPhoto(null); setSelected(null); setShowAccount(false); setStatus('');
    } catch { setStatus('Não foi possível encerrar a sessão. Tente novamente.'); }
    finally { authLock.current = false; setBusy(false); }
  }

  return (
    <SafeAreaView style={s.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8f7f4" />
      <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.header}>
          <View><Text style={s.brand}>clauthor<Text style={{color:'#e5444e'}}>.</Text></Text><Text style={s.caption}>ESTÚDIO</Text></View>
          <Pressable accessibilityRole="button" onPress={() => {setShowAccount(v => !v); setTimeout(() => scroll.current?.scrollTo({y:0,animated:true}), 50);}} style={s.pill}><Text style={s.bold}>{signedIn ? 'Minha conta' : 'Entrar'}</Text></Pressable>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <Text style={s.testLabel}>Versão interna · sem cobrança ou geração</Text>
          {showAccount && <View style={s.panel}>
            <Text style={s.heading}>Minha conta</Text>
            {!accountClient ? <Text style={s.muted}>Configure o backend de teste para entrar e consultar seus créditos. Nenhum login ou saldo é simulado.</Text> : signedIn ? <>
              <Text style={s.big}>{photos === null ? 'Saldo indisponível' : String(photos) + ' fotos'}</Text>
              <Text style={s.muted}>Saldo de fotos calculado a partir dos tokens disponíveis, descontando reservas.</Text>
              <Action label="Atualizar saldo" onPress={refresh} disabled={busy} />
              <Action label="Sair" onPress={logout} disabled={busy} secondary />
            </> : <>
              <TextInput accessibilityLabel="E-mail" placeholder="E-mail de teste" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" style={s.input} />
              <TextInput accessibilityLabel="Senha" placeholder="Senha" secureTextEntry value={password} onChangeText={setPassword} style={s.input} />
              <Action label="Entrar na conta de teste" onPress={login} disabled={!email.trim() || !password || busy}/>
            </>}
            {busy && <ActivityIndicator />}
          </View>}
          <Text style={s.hello}>O que você quer criar hoje<Text style={{color:'#e5444e'}}>?</Text></Text>
          <Text style={s.muted}>Escolha uma referência e adicione sua foto. Neste teste, sua imagem permanece no aparelho.</Text>
          <View style={s.grid}>{references.map(item => (
            <Pressable accessibilityRole="button" accessibilityState={{selected: selected?.id === item.id}} key={item.id} onPress={() => select(item)} style={[s.card, selected?.id === item.id && s.selected]}>
              <View style={s.imageRow}>{item.images.length ? item.images.map(uri => failedImages.includes(uri)
                ? <View key={uri} style={[s.cover,s.imagePlaceholder]}><Text style={s.caption}>Referência indisponível</Text></View>
                : <Image key={uri} source={{uri}} resizeMode="cover" style={s.cover} onError={() => setFailedImages(old => old.includes(uri) ? old : [...old,uri])} />)
                : <View style={[s.cover,s.imagePlaceholder]}><Text style={s.caption}>Referências a sincronizar</Text></View>}</View>
              <Text style={s.cardTitle}>{item.label}</Text>
              <Text style={s.caption}>{item.subtitle}</Text>
            </Pressable>
          ))}</View>
          {selected && <View style={s.panel}>
            <Text style={s.heading}>Sua foto · {selected.label}</Text>
            <Text style={s.muted}>Escolha uma imagem nítida. Ela não será enviada ao servidor nesta versão.</Text>
            {photo && <><Image source={{uri:photo.uri}} style={s.preview} resizeMode="contain" /><Text style={s.caption}>Foto original selecionada</Text></>}
            {photoBusy && <ActivityIndicator />}
            <Action label="Tirar foto" onPress={() => pick(true)} disabled={photoBusy}/>
            <Action label="Escolher da galeria" onPress={() => pick(false)} disabled={photoBusy} secondary/>
            {photo && <>
              <Action label="Compartilhar foto original" onPress={sharePhoto} secondary/>
              <Action label="Remover foto" onPress={() => setPhoto(null)} secondary/>
              <Action label="Consultar minha conta" onPress={() => {setShowAccount(true); scroll.current?.scrollTo({y:0,animated:true});}}/>
              <Text style={s.caption}>Geração e compra serão habilitadas após validar o fluxo nativo de créditos.</Text>
            </>}
          </View>}
          <Action label="Testar notificação local" onPress={notifyTest} secondary />
          {!!status && <Text accessibilityLiveRegion="polite" style={s.status}>{status}</Text>}
        </ScrollView>
        <View style={s.composer}>
          <TextInput accessibilityLabel="Qual álbum deseja criar?" placeholder="Qual álbum deseja criar?" style={s.chatInput} value={ask} onChangeText={setAsk} returnKeyType="send" onSubmitEditing={submitChat} />
          <Pressable accessibilityRole="button" accessibilityLabel="Enviar" onPress={submitChat} disabled={!ask.trim()} style={[s.send, !ask.trim() && {opacity:0.4}]}><Text style={s.sendText}>↑</Text></Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export default function App() { return <SafeAreaProvider><Studio /></SafeAreaProvider>; }

const s = StyleSheet.create({
  root:{flex:1, backgroundColor:'#f8f7f4'}, header:{paddingHorizontal:20,paddingVertical:12,flexDirection:'row',justifyContent:'space-between',alignItems:'center',borderBottomWidth:1,borderColor:'#e8e4de'},
  brand:{fontSize:27,fontWeight:'900',letterSpacing:-1.6,color:'#171717'}, caption:{fontSize:12,color:'#666',lineHeight:17}, bold:{fontWeight:'700',color:'#202020'},
  pill:{borderRadius:24,borderWidth:1,borderColor:'#dedad4',paddingVertical:10,paddingHorizontal:16}, content:{padding:20,gap:15,paddingBottom:30},
  testLabel:{color:'#914a11',backgroundColor:'#f4e8d8',padding:9,borderRadius:9,fontSize:12,fontWeight:'600'},
  hello:{fontSize:39,fontWeight:'700',letterSpacing:-1.7,lineHeight:43,color:'#171717',marginTop:5}, muted:{fontSize:15,lineHeight:22,color:'#57534e'},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:10}, card:{width:'48%',flexGrow:1,borderWidth:1,borderColor:'#e4e0da',backgroundColor:'#fff',borderRadius:17,padding:9,gap:5}, selected:{borderColor:'#e5444e',borderWidth:2},
  imageRow:{flexDirection:'row',height:142,backgroundColor:'#e9e4dc',borderRadius:12,overflow:'hidden'}, cover:{flex:1,height:142}, imagePlaceholder:{justifyContent:'center',alignItems:'center',padding:6},
  cardTitle:{fontSize:17,fontWeight:'700',color:'#171717'}, panel:{borderRadius:20,padding:16,gap:12,backgroundColor:'#fff',borderWidth:1,borderColor:'#e4e0da'}, heading:{fontWeight:'700',fontSize:21,color:'#171717'},
  big:{fontSize:28,fontWeight:'700',color:'#171717'}, input:{borderWidth:1,borderColor:'#ddd8d1',padding:12,borderRadius:12,fontSize:16,color:'#171717'},
  preview:{height:210,width:'100%',borderRadius:12,backgroundColor:'#eeeae4'}, action:{borderRadius:16,paddingVertical:14,paddingHorizontal:12,backgroundColor:'#181818',alignItems:'center'},
  secondary:{borderWidth:1,borderColor:'#ddd8d1',backgroundColor:'#fff'}, actionText:{fontSize:15,fontWeight:'600',color:'#fff'}, status:{fontSize:14,color:'#7d2630',lineHeight:20,padding:8},
  composer:{flexDirection:'row',gap:8,alignItems:'center',padding:10,margin:12,borderRadius:25,borderWidth:1,borderColor:'#dedad4',backgroundColor:'#fff'}, chatInput:{flex:1,fontSize:16,padding:9,color:'#171717'}, send:{height:42,width:42,borderRadius:24,backgroundColor:'#171717',alignItems:'center',justifyContent:'center'}, sendText:{color:'#fff',fontSize:24,fontWeight:'600'},
});
