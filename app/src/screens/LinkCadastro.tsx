import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Timestamp, collection, deleteDoc, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Avatar, Btn, Card, Chip, Empty, Icon, Pill, useT } from '../ui';
import { Member, Network, useList } from '../data';
import { confirmar, openUrl, siteOrigin, toast, waLink } from '../extra';

const digits = (s: string) => (s || '').replace(/\D/g, '');
const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const ageOf = (iso: string) => {
  const b = new Date(iso + 'T12:00:00'); const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--;
  return a;
};

export function LinkCadastro({ c }: any) {
  const t = useT();
  const mid = c.ministry.id;
  const [days, setDays] = useState(14);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dup, setDup] = useState<{ id: string; name: string } | null>(null);
  const adm = useList<any>(() => collection(db, 'ministries', mid, 'adminSettings'), [mid]);
  const apps = useList<any>(() => collection(db, 'ministries', mid, 'applications'), [mid]);
  const reg: any = adm.find((x: any) => x.id === 'registration');
  const exp = reg?.expiresAt?.toMillis ? reg.expiresAt.toMillis() : 0;
  const expired = !!reg && exp < Date.now();
  const origin = siteOrigin();
  const url = reg ? `${origin}/?cadastro=${reg.code}` : '';
  const list = [...apps].sort((x: any, y: any) => (y.createdAt?.toMillis?.() || 0) - (x.createdAt?.toMillis?.() || 0));

  const create = async () => {
    if (reg && !confirmar('Já existe um link. Gerar um novo desativa o anterior. Continuar?')) return;
    setBusy(true);
    try {
      if (reg?.code) await deleteDoc(doc(db, 'registrationLinks', reg.code)).catch(() => {});
      const code = doc(collection(db, 'registrationLinks')).id;
      const e = Timestamp.fromMillis(Date.now() + days * 864e5);
      const b = writeBatch(db);
      b.set(doc(db, 'registrationLinks', code), { ministryId: mid, ministryName: c.ministry.name, networks: c.networks.map((n: Network) => ({ id: n.id, name: n.name })), active: true, expiresAt: e, createdBy: c.user.uid, createdAt: serverTimestamp() });
      b.set(doc(db, 'ministries', mid, 'adminSettings', 'registration'), { code, expiresAt: e, createdAt: serverTimestamp() });
      await b.commit();
      toast('Link gerado.');
    } catch { toast('Não foi possível gerar o link.'); }
    finally { setBusy(false); }
  };
  const revoke = async () => {
    if (!reg || !confirmar('Desativar o link? Quem ainda não preencheu não conseguirá mais enviar.')) return;
    await deleteDoc(doc(db, 'registrationLinks', reg.code)).catch(() => {});
    await deleteDoc(doc(db, 'ministries', mid, 'adminSettings', 'registration')).catch(() => {});
    toast('Link desativado.');
  };
  const copy = () => { try { (navigator as any).clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {} };

  const approve = async (a: any, force = false) => {
    const em = (a.email || '').toLowerCase(); const ph = digits(a.phone);
    const d = c.members.find((m: Member) => (em && (m.email || '').toLowerCase() === em) || (ph.length >= 10 && digits(m.phone || '') === ph) || norm(m.name) === norm(a.name));
    if (d && !force) { setDup({ id: a.id, name: d.name }); return; }
    try {
      const mref = doc(collection(db, 'ministries', mid, 'members'));
      const b = writeBatch(db);
      b.set(mref, { name: a.name, role: 'Membro', funcoes: [], networkIds: (a.networkIds || []).filter((id: string) => c.networks.some((n: Network) => n.id === id)), email: em, phone: a.phone, bday: (a.birth || '').slice(5), createdAt: serverTimestamp() });
      b.set(doc(db, 'ministries', mid, 'private', mref.id), { address: a.address, civil: a.civil || '', baptized: a.baptized || '', notes: a.notes || '', skills: a.skills || '', birth: a.birth, emName: a.emName || '', emPhone: a.emPhone || '', guardName: a.guardName || '', guardPhone: a.guardPhone || '', source: 'link', consentAt: a.createdAt || serverTimestamp() });
      b.delete(doc(db, 'ministries', mid, 'applications', a.id));
      await b.commit();
      setDup(null);
      toast(`${a.name} foi cadastrado(a).`);
    } catch { toast('Não foi possível aprovar.'); }
  };
  const discard = (a: any) => { if (confirmar(`Descartar o cadastro de ${a.name}? Os dados enviados serão apagados.`)) deleteDoc(doc(db, 'ministries', mid, 'applications', a.id)).then(() => toast('Cadastro descartado.')).catch(() => toast('Não foi possível descartar.')); };

  return (
    <View>
      <Card>
        <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800' }}>Link de cadastro de membro</Text>
        <Text style={{ color: t.mut, fontSize: 13, marginVertical: 6 }}>Envie o link para quem quer se cadastrar. A pessoa preenche sem login e você aprova aqui. Nome, data de nascimento, telefone e endereço são obrigatórios.</Text>
        {reg ? (
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <Pill text={expired ? 'Expirado' : 'Ativo'} color="#fff" bg={expired ? '#C62828' : t.ok} />
              <Text style={{ color: t.mut, fontSize: 12, marginLeft: 8 }}>válido até {new Date(exp).toLocaleDateString('pt-BR')}</Text>
            </View>
            <View style={{ backgroundColor: t.chip, borderRadius: 14, padding: 12 }}><Text selectable style={{ color: t.ac, fontWeight: '700' }}>{url}</Text></View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
              <Btn icon="logo-whatsapp" title="Enviar no WhatsApp" disabled={expired} onPress={() => openUrl('https://wa.me/?text=' + encodeURIComponent(`Olá! 🙏 Faça seu cadastro em *${c.ministry.name}* por este link (leva 2 minutos):\n${url}`))} />
              {Platform.OS === 'web' && <Btn kind="ghost" icon="copy-outline" title={copied ? 'Copiado ✓' : 'Copiar link'} onPress={copy} />}
              <Btn kind="danger" icon="close-circle-outline" title="Desativar" onPress={revoke} />
            </View>
          </View>
        ) : <Text style={{ color: t.mut, marginBottom: 4 }}>Nenhum link ativo.</Text>}
        <Text style={{ color: t.mut, fontWeight: '700', fontSize: 12, marginTop: 10 }}>{reg ? 'Gerar um novo link (desativa o atual)' : 'Gerar link'} · validade</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[7, 14, 30].map((d) => <Chip key={d} text={`${d} dias`} on={days === d} onPress={() => setDays(d)} />)}</View>
        <Btn icon="link-outline" title={busy ? 'Gerando...' : reg ? 'Gerar novo link' : 'Gerar link'} onPress={create} disabled={busy} />
        <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>Atenção: quem tiver o link consegue enviar cadastros. Use a validade curta e desative quando terminar. A lista de áreas do formulário é a de quando o link foi gerado.</Text>
      </Card>

      <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800', marginVertical: 8 }}>Cadastros aguardando aprovação ({list.length})</Text>
      {list.length === 0 && <Empty icon="mail-open-outline" text="Nenhum cadastro novo. Quando alguém preencher o formulário, ele aparece aqui." />}
      {list.map((a: any) => {
        const age = /^\d{4}-\d{2}-\d{2}$/.test(a.birth || '') ? ageOf(a.birth) : null;
        const interests = (a.networkIds || []).map((id: string) => c.networks.find((n: Network) => n.id === id)?.name).filter(Boolean);
        return (
          <Card key={a.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
              <Avatar name={a.name} size={40} />
              <Text style={{ color: t.ink, fontWeight: '800', marginLeft: 4 }}>{a.name}</Text>
              {age !== null && <Pill text={`${age} anos`} />}
              {age !== null && age < 18 && <Pill text="MENOR DE IDADE" color="#fff" bg="#C62828" />}
            </View>
            <Text style={{ color: t.mut, fontSize: 13, marginTop: 6 }}>📞 {a.phone}{a.email ? '  ·  ✉️ ' + a.email : ''}</Text>
            <Text style={{ color: t.mut, fontSize: 13 }}>📍 {a.address}</Text>
            {!!a.birth && <Text style={{ color: t.mut, fontSize: 13 }}>🎂 {a.birth.split('-').reverse().join('/')}</Text>}
            {!!a.guardName && <Text style={{ color: t.ink, fontSize: 13, fontWeight: '700' }}>Responsável: {a.guardName} · {a.guardPhone}</Text>}
            {interests.length > 0 && <Text style={{ color: t.mut, fontSize: 13 }}>Quer servir em: {interests.join(', ')}</Text>}
            {!!a.skills && <Text style={{ color: t.mut, fontSize: 13 }}>Dons: {a.skills}</Text>}
            {!!a.civil && <Text style={{ color: t.mut, fontSize: 13 }}>Estado civil: {a.civil}{a.baptized ? ' · batizado: ' + (a.baptized === 'sim' ? 'sim' : 'não') : ''}</Text>}
            {!!a.emName && <Text style={{ color: t.mut, fontSize: 13 }}>Emergência: {a.emName} {a.emPhone}</Text>}
            {!!a.notes && <Text style={{ color: t.mut, fontSize: 13 }}>Obs.: {a.notes}</Text>}
            {dup?.id === a.id && (
              <View style={{ backgroundColor: '#FEF3C7', borderColor: '#D97706', borderWidth: 1, borderRadius: 12, padding: 10, marginTop: 8 }}>
                <Text style={{ color: '#7C2D12', fontWeight: '800' }}>⚠ Possível duplicado: já existe “{dup.name}” com dados parecidos.</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn small title="Aprovar mesmo assim" onPress={() => approve(a, true)} /><Btn small kind="ghost" title="Cancelar" onPress={() => setDup(null)} /></View>
              </View>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
              <Btn small icon="checkmark" title="Aprovar" onPress={() => approve(a)} />
              <Btn small kind="ghost" icon="logo-whatsapp" title="Falar no WhatsApp" onPress={() => openUrl(waLink(a.phone, `Olá, ${(a.name || '').split(' ')[0]}! Recebemos seu cadastro em ${c.ministry.name}. 🙏`))} />
              <Btn small kind="danger" icon="trash-outline" title="Descartar" onPress={() => discard(a)} />
            </View>
          </Card>
        );
      })}
    </View>
  );
}
export function AppsBadge({ c }: any) {
  const apps = useList<any>(() => collection(db, 'ministries', c.ministry.id, 'applications'), [c.ministry.id]);
  if (!apps.length) return null;
  return (
    <View style={{ marginLeft: 'auto', minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: '#C62828', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{apps.length}</Text>
    </View>
  );
}

export function PendingBanner({ c, hide, onOpen }: any) {
  const apps = useList<any>(() => collection(db, 'ministries', c.ministry.id, 'applications'), [c.ministry.id]);
  if (hide || !apps.length) return null;
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" style={{ backgroundColor: '#FEF3C7', borderColor: '#D97706', borderWidth: 2, borderRadius: 16, padding: 12, marginVertical: 8, flexDirection: 'row', alignItems: 'center' }}>
      <Icon name="mail-unread-outline" size={22} color="#B45309" style={{ marginRight: 10 }} />
      <Text style={{ color: '#7C2D12', fontWeight: '800', flex: 1 }}>{apps.length} cadastro(s) aguardando aprovação. Toque para revisar e aprovar.</Text>
      <Icon name="chevron-forward" size={18} color="#B45309" />
    </Pressable>
  );
}