import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, View } from 'react-native';
import { addDoc, collection, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Btn, Card, Chip, DateField, Icon, TextField, useT } from '../ui';

const CIVIL = ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)'];
const digits = (s: string) => (s || '').replace(/\D/g, '');
const ageOf = (iso: string) => {
  const b = new Date(iso + 'T12:00:00'); const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a;
};
const blank = { name: '', birth: '', phone: '', address: '', email: '', civil: '', baptized: '', skills: '', networkIds: [] as string[], emName: '', emPhone: '', guardName: '', guardPhone: '', notes: '', consent: false };

export default function Cadastro({ code }: { code: string }) {
  const t = useT();
  const [st, setSt] = useState<'load' | 'ok' | 'bad' | 'expired' | 'done' | 'net'>('load');
  const [link, setLink] = useState<any>(null);
  const [f, setF] = useState<any>(blank);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: any) => setF({ ...f, [k]: v });

  useEffect(() => {
    if (!code || code.includes('/')) { setSt('bad'); return; }
    Promise.race([getDoc(doc(db, 'registrationLinks', code)), new Promise<any>((_, rej) => setTimeout(() => rej({ code: 'timeout' }), 15000))]).then((s: any) => {
      if (!s.exists()) { setSt('bad'); return; }
      const d: any = s.data();
      if (d.active !== true) { setSt('bad'); return; }
      if (!d.expiresAt?.toMillis || d.expiresAt.toMillis() < Date.now()) { setSt('expired'); return; }
      setLink(d); setSt('ok');
    }).catch((e: any) => setSt(e?.code === 'permission-denied' ? 'bad' : 'net'));
  }, [code]);

  const valid = /^\d{4}-\d{2}-\d{2}$/.test(f.birth);
  const age = valid ? ageOf(f.birth) : null;
  const minor = age !== null && age < 18;

  const submit = async () => {
    setErr('');
    const name = f.name.trim();
    if (!/\S+\s+\S+/.test(name) || name.length < 3) { setErr('Digite o nome completo (nome e sobrenome).'); return; }
    if (!valid || age === null || age < 0 || age > 110 || new Date(f.birth + 'T12:00:00') > new Date()) { setErr('Informe uma data de nascimento válida.'); return; }
    if (digits(f.phone).length < 10 || digits(f.phone).length > 13) { setErr('Informe o telefone com DDD.'); return; }
    if (f.address.trim().length < 8) { setErr('Informe o endereço completo (rua, número, bairro e cidade).'); return; }
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) { setErr('O e-mail informado não parece válido.'); return; }
    if (minor && (f.guardName.trim().length < 3 || digits(f.guardPhone).length < 10)) { setErr('Para menores de 18 anos, informe o nome e o telefone do responsável.'); return; }
    if (!f.consent) { setErr('Marque a autorização para enviar o cadastro.'); return; }
    setBusy(true);
    try {
      const data: any = { linkCode: code, name, birth: f.birth, phone: f.phone.trim(), address: f.address.trim(), consent: true, createdAt: serverTimestamp() };
      const opt: [string, string][] = [['email', f.email.trim().toLowerCase()], ['civil', f.civil], ['baptized', f.baptized], ['skills', f.skills.trim()], ['emName', f.emName.trim()], ['emPhone', f.emPhone.trim()], ['guardName', f.guardName.trim()], ['guardPhone', f.guardPhone.trim()], ['notes', f.notes.trim()]];
      opt.forEach(([k, v]) => { if (v) data[k] = v.slice(0, 300); });
      if (f.networkIds.length) data.networkIds = f.networkIds;
      await addDoc(collection(db, 'ministries', link.ministryId, 'applications'), data);
      setSt('done');
    } catch (e: any) {
      setErr(e?.code === 'permission-denied' ? 'Este link não está mais ativo. Peça um novo link ao líder.' : 'Não foi possível enviar. Verifique a conexão e tente de novo.');
    } finally { setBusy(false); }
  };

  const openPriv = () => { try { window.open('/privacidade.html', '_blank'); } catch {} };
  const nets: { id: string; name: string }[] = link?.networks || [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ padding: 18, paddingBottom: 60 }}>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        {st === 'load' && <ActivityIndicator color={t.ac} style={{ marginTop: 60 }} />}
        {(st === 'bad' || st === 'expired') && (
          <Card style={{ marginTop: 40, alignItems: 'center' }}>
            <Icon name="link-outline" size={36} color={t.mut} />
            <Text style={{ color: t.ink, fontWeight: '800', marginTop: 8 }}>{st === 'expired' ? 'Este link expirou' : 'Link inválido ou desativado'}</Text>
            <Text style={{ color: t.mut, textAlign: 'center', marginTop: 4 }}>Peça um novo link ao líder da igreja.</Text>
          </Card>
        )}
        {st === 'net' && (
          <Card style={{ marginTop: 40, alignItems: 'center' }}>
            <Icon name="cloud-offline-outline" size={36} color={t.mut} />
            <Text style={{ color: t.ink, fontWeight: '800', marginTop: 8 }}>Não foi possível carregar o formulário</Text>
            <Text style={{ color: t.mut, textAlign: 'center', marginTop: 4 }}>Parece um problema de conexão. Tente de novo, alterne entre Wi-Fi e dados móveis, desative VPN ou economia de dados, ou abra o link no Chrome em vez do navegador do WhatsApp.</Text>
            <Btn title="Tentar de novo" onPress={() => { try { window.location.reload(); } catch {} }} />
          </Card>
        )}
        {st === 'done' && (
          <Card style={{ marginTop: 40, alignItems: 'center' }}>
            <Icon name="checkmark-circle" size={48} color={t.ok} />
            <Text style={{ color: t.ink, fontSize: 20, fontWeight: '800', marginTop: 8 }}>Cadastro enviado! 🙏</Text>
            <Text style={{ color: t.mut, textAlign: 'center', marginTop: 4 }}>A liderança de {link?.ministryName} vai analisar e entrar em contato.</Text>
            <Btn kind="ghost" title="Enviar outro cadastro (ex.: familiar)" onPress={() => { setF(blank); setSt('ok'); }} />
          </Card>
        )}
        {st === 'ok' && (
          <View>
            <Text style={{ color: t.ac, fontSize: 13, fontWeight: '800', marginTop: 8 }}>{(link?.ministryName || '').toUpperCase()}</Text>
            <Text style={{ color: t.ink, fontSize: 26, fontWeight: '800', marginBottom: 4 }}>Cadastro de membro</Text>
            <Text style={{ color: t.mut, marginBottom: 14 }}>Leva cerca de 2 minutos. Campos com * são obrigatórios.</Text>

            <Card>
              <TextField label="Nome completo *" value={f.name} onChangeText={set('name')} autoCapitalize="words" />
              <DateField label="Data de nascimento *" value={f.birth} onChange={set('birth')} />
              <TextField label="Telefone / WhatsApp (com DDD) *" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="(61) 99999-9999" />
              <TextField label="Endereço completo *" value={f.address} onChangeText={set('address')} autoCapitalize="sentences" placeholder="Rua, número, bairro, cidade" />
            </Card>

            {minor && (
              <Card style={{ borderColor: t.ac, borderWidth: 2 }}>
                <Text style={{ color: t.ink, fontWeight: '800', marginBottom: 4 }}>Responsável pelo menor *</Text>
                <Text style={{ color: t.mut, fontSize: 12, marginBottom: 8 }}>Para menores de 18 anos, o cadastro precisa de um responsável.</Text>
                <TextField label="Nome do responsável *" value={f.guardName} onChangeText={set('guardName')} autoCapitalize="words" />
                <TextField label="Telefone do responsável *" value={f.guardPhone} onChangeText={set('guardPhone')} keyboardType="phone-pad" />
              </Card>
            )}

            <Card>
              <Text style={{ color: t.ink, fontWeight: '800', marginBottom: 8 }}>Opcional</Text>
              <TextField label="E-mail" value={f.email} onChangeText={set('email')} keyboardType="email-address" hint="Necessário para acessar o app. Sem e-mail você fica cadastrado, mas não consegue entrar no app." />
              <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Estado civil</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>{CIVIL.map((x) => <Chip key={x} text={x} on={f.civil === x} onPress={() => set('civil')(f.civil === x ? '' : x)} />)}</View>
              <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Batizado(a)?</Text>
              <View style={{ flexDirection: 'row', marginBottom: 8 }}><Chip text="Sim" on={f.baptized === 'sim'} onPress={() => set('baptized')(f.baptized === 'sim' ? '' : 'sim')} /><Chip text="Não" on={f.baptized === 'nao'} onPress={() => set('baptized')(f.baptized === 'nao' ? '' : 'nao')} /></View>
              {nets.length > 0 && (
                <View style={{ marginBottom: 8 }}>
                  <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Em quais áreas gostaria de participar ou servir?</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{nets.map((n) => { const on = f.networkIds.includes(n.id); return <Chip key={n.id} text={n.name} on={on} onPress={() => set('networkIds')(on ? f.networkIds.filter((x: string) => x !== n.id) : [...f.networkIds, n.id])} />; })}</View>
                </View>
              )}
              <TextField label="Dons e habilidades" value={f.skills} onChangeText={set('skills')} autoCapitalize="sentences" placeholder="Ex.: toco violão, edito vídeos, cozinho" />
              <TextField label="Contato de emergência (nome)" value={f.emName} onChangeText={set('emName')} autoCapitalize="words" />
              <TextField label="Contato de emergência (telefone)" value={f.emPhone} onChangeText={set('emPhone')} keyboardType="phone-pad" />
              <TextField label="Observações" value={f.notes} onChangeText={set('notes')} multiline numberOfLines={3} autoCapitalize="sentences" />
            </Card>

            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <Text onPress={() => set('consent')(!f.consent)} accessibilityRole="checkbox" style={{ fontSize: 24, color: t.ac, marginRight: 8 }}>{f.consent ? '☑' : '☐'}</Text>
                <Text style={{ color: t.ink, fontSize: 13, flex: 1 }}>
                  Autorizo {link?.ministryName} a guardar e usar estes dados para organizar as atividades da igreja{minor ? ' (declaro ser o responsável legal pelo menor)' : ''}. Li a <Text onPress={openPriv} style={{ color: t.ac, fontWeight: '700' }}>Política de Privacidade</Text>.
                </Text>
              </View>
              <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>Seu nome, telefone e aniversário ficam visíveis aos membros do ministério. Endereço e demais dados ficam restritos à liderança.</Text>
            </Card>

            {!!err && <Text style={{ color: t.err, fontWeight: '700', marginBottom: 8 }}>{err}</Text>}
            <Btn icon="paper-plane-outline" title={busy ? 'Enviando...' : 'Enviar cadastro'} onPress={submit} disabled={busy} />
          </View>
        )}
      </View>
    </ScrollView>
  );
}