import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Importar } from './Extras';
import { Regras } from './Regras';
import { LinkCadastro, PendingBanner } from './LinkCadastro';
import { ALERT_RED, Avatar, Btn, Card, Chip, DateField, Empty, Icon, Pill, Sheet, TextField, useT } from '../ui';
import { CATALOG, Member, Network, funcs, leadersOf, muid, removeMember, todayStr } from '../data';

const CIVIL = ['Solteiro(a)', 'Casado(a)', 'União estável', 'Divorciado(a)', 'Viúvo(a)'];
const SUBS = ['members', 'networks', 'notices', 'schedules', 'unavailability', 'messages', 'rsvp', 'private'];
const confirmar = (msg: string) => (Platform.OS === 'web' ? window.confirm(msg) : true);

async function delDocs(docs: any[]) {
  for (let i = 0; i < docs.length; i += 400) {
    const b = writeBatch(db);
    docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit();
  }
}

async function deleteMinistry(mid: string) {
  for (const sub of SUBS) {
    const snap = await getDocs(collection(db, 'ministries', mid, sub));
    await delDocs(snap.docs);
  }
  await deleteDoc(doc(db, 'ministries', mid));
}

async function clearPast(mid: string) {
  const snap = await getDocs(collection(db, 'ministries', mid, 'schedules'));
  const old = snap.docs.filter((d) => ((d.data() as any).date || '') < todayStr());
  await delDocs(old);
  return old.length;
}

function FuncPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  const [custom, setCustom] = useState('');
  const toggle = (x: string) => onChange(value.includes(x) ? value.filter((v) => v !== x) : [...value, x]);
  const extras = value.filter((v) => !CATALOG.some((g) => g.items.includes(v)));
  const addCustom = () => { const v = custom.trim(); if (v && !value.includes(v)) onChange([...value, v]); setCustom(''); };
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Funções e cargos ({value.length})</Text>
      {CATALOG.map((g) => (
        <View key={g.group} style={{ marginBottom: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}><Icon name={g.icon} size={15} color={t.ac} /><Text style={{ color: t.ink, fontWeight: '700', fontSize: 13, marginLeft: 6 }}>{g.group}</Text></View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{g.items.map((it) => <Chip key={it} text={it} on={value.includes(it)} onPress={() => toggle(it)} />)}</View>
        </View>
      ))}
      {extras.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{extras.map((it) => <Chip key={it} icon="create-outline" text={it} on onPress={() => toggle(it)} />)}</View>}
      <TextField value={custom} onChangeText={setCustom} placeholder="Outra função (digite e toque em Adicionar)" autoCapitalize="sentences" onSubmitEditing={addCustom} />
      <Btn small kind="ghost" icon="add" title="Adicionar função" onPress={addCustom} />
    </View>
  );
}

const blank = { name: '', email: '', phone: '', bday: '', civil: '', address: '', joined: '', baptized: '', notes: '', funcoes: [] as string[], networkIds: [] as string[] };

function Form({ c, editing, onDone }: any) {
  const t = useT();
  const [f, setF] = useState<any>(blank);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const m: any = editing;
    setF(m ? { name: m.name || '', email: m.email || '', phone: m.phone || '', bday: m.bday ? '2000-' + m.bday : '', civil: m.civil || '', address: m.address || '', joined: m.joined || '', baptized: m.baptized || '', notes: m.notes || '', funcoes: funcs(m), networkIds: m.networkIds || [] } : blank);
    if (m) getDoc(doc(db, 'ministries', c.ministry.id, 'private', m.id)).then((s) => { const p: any = s.exists() ? s.data() : {}; setF((x: any) => ({ ...x, civil: p.civil || x.civil, address: p.address || x.address, joined: p.joined || x.joined, baptized: p.baptized || x.baptized, notes: p.notes || x.notes })); }).catch(() => {});
    setErr(''); setOk('');
  }, [editing?.id]);
  const set = (k: string) => (v: any) => setF({ ...f, [k]: v });

  const save = async () => {
    setErr(''); setOk('');
    const email = f.email.trim().toLowerCase();
    if (!f.name.trim()) { setErr('Digite o nome completo.'); return; }
    if (email && !/^\S+@\S+\.\S+$/.test(email)) { setErr('E-mail inválido.'); return; }
    if (email && c.members.some((m: Member) => m.id !== editing?.id && (m.email || '').toLowerCase() === email)) { setErr('Já existe uma pessoa cadastrada com este e-mail.'); return; }
    setBusy(true);
    try {
      const data: any = { name: f.name.trim(), email, phone: f.phone.trim(), bday: f.bday ? f.bday.slice(5) : '', funcoes: f.funcoes, role: f.funcoes[0] || 'Membro', networkIds: f.networkIds };
      const priv = { civil: f.civil, address: f.address.trim(), joined: f.joined, baptized: f.baptized, notes: f.notes.trim() };
      if (editing) { const b = writeBatch(db); b.update(doc(db, 'ministries', c.ministry.id, 'members', editing.id), { ...data, civil: deleteField(), address: deleteField(), joined: deleteField(), baptized: deleteField(), notes: deleteField() }); b.set(doc(db, 'ministries', c.ministry.id, 'private', editing.id), priv); await b.commit(); onDone(); }
      else { const nref = doc(collection(db, 'ministries', c.ministry.id, 'members')); const b = writeBatch(db); b.set(nref, { ...data, createdAt: serverTimestamp() }); b.set(doc(db, 'ministries', c.ministry.id, 'private', nref.id), priv); await b.commit(); setOk(`${data.name} foi cadastrado(a).`); setF(blank); }
    } catch (e: any) { setErr(e.code === 'permission-denied' ? 'Sem permissão. Só administradores cadastram membros.' : e.message || 'Erro'); }
    finally { setBusy(false); }
  };

  return (
    <Card>
      <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800', marginBottom: 12 }}>{editing ? `Editar: ${editing.name}` : 'Cadastrar novo membro'}</Text>
      <TextField label="Nome completo *" value={f.name} onChangeText={set('name')} autoCapitalize="words" />
      <TextField label="E-mail" value={f.email} onChangeText={set('email')} keyboardType="email-address" hint="Obrigatório para a pessoa acessar o app: ela cria a conta com este e-mail, confirma o e-mail e entra automaticamente." />
      <TextField label="Telefone / WhatsApp" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
      <DateField label="Data de nascimento" value={f.bday} onChange={set('bday')} />
      <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Estado civil</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 }}>{CIVIL.map((x) => <Chip key={x} text={x} on={f.civil === x} onPress={() => set('civil')(f.civil === x ? '' : x)} />)}</View>
      <TextField label="Endereço" value={f.address} onChangeText={set('address')} autoCapitalize="sentences" />
      <DateField label="Membro desde" value={f.joined} onChange={set('joined')} />
      <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Batizado(a)</Text>
      <View style={{ flexDirection: 'row', marginBottom: 12 }}><Chip text="Sim" on={f.baptized === 'sim'} onPress={() => set('baptized')(f.baptized === 'sim' ? '' : 'sim')} /><Chip text="Não" on={f.baptized === 'nao'} onPress={() => set('baptized')(f.baptized === 'nao' ? '' : 'nao')} /></View>
      <FuncPicker value={f.funcoes} onChange={set('funcoes')} />
      {c.networks.length > 0 && (
        <View style={{ marginBottom: 8 }}>
          <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Áreas em que participa</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {c.networks.map((n: Network) => { const on = f.networkIds.includes(n.id); return <Chip key={n.id} text={n.name} on={on} onPress={() => set('networkIds')(on ? f.networkIds.filter((x: string) => x !== n.id) : [...f.networkIds, n.id])} />; })}
          </View>
        </View>
      )}
      <TextField label="Observações" value={f.notes} onChangeText={set('notes')} multiline numberOfLines={3} autoCapitalize="sentences" />
      {!!err && <Text style={{ color: t.err, marginBottom: 8 }}>{err}</Text>}
      {!!ok && <Text style={{ color: t.ok, marginBottom: 8, fontWeight: '700' }}>✓ {ok}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Btn icon="save-outline" title={busy ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar'} onPress={save} disabled={busy} />
        {editing && <Btn kind="ghost" title="Cancelar" onPress={onDone} />}
      </View>
    </Card>
  );
}

export default function Admin(c: any) {
  const t = useT();
  const [tab, setTab] = useState<'cad' | 'pes' | 'min' | 'imp' | 'reg' | 'lnk'>('cad');
  const [editing, setEditing] = useState<Member | null>(null);
  const [q, setQ] = useState('');
  const [name, setName] = useState(c.ministry?.name || '');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState('');
  const [del, setDel] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  if (!c.isAdmin) return <Empty icon="lock-closed-outline" text="Área restrita aos administradores do ministério." />;
  const admins = leadersOf(c.ministry);
  const withAcc = c.members.filter((m: Member) => !!muid(m)).length;
  const list = c.members.filter((m: Member) => (m.name + ' ' + (m.email || '') + ' ' + funcs(m).join(' ')).toLowerCase().includes(q.toLowerCase())).sort((a: Member, b: Member) => a.name.localeCompare(b.name));
  const flash = (s: string) => { setMsg(s); setTimeout(() => setMsg(''), 3500); };

  const rename = async () => { if (!name.trim()) return; await updateDoc(doc(db, 'ministries', c.ministry.id), { name: name.trim() }).then(() => flash('Nome atualizado.')).catch(() => flash('Não foi possível renomear.')); };
  const copy = () => { try { (navigator as any).clipboard.writeText(c.ministry.inviteCode || ''); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const migrate = async () => {
    if (!confirmar('Mover endereço, estado civil, batismo e observações para a área privada (só administradores e a própria pessoa leem)? É seguro repetir.')) return;
    try {
      const snap = await getDocs(collection(db, 'ministries', c.ministry.id, 'members'));
      const keys = ['civil', 'address', 'joined', 'baptized', 'notes'];
      const todo = snap.docs.filter((d: any) => keys.some((k) => (d.data() as any)[k] !== undefined));
      for (let i = 0; i < todo.length; i += 200) {
        const b = writeBatch(db);
        todo.slice(i, i + 200).forEach((d: any) => {
          const x: any = d.data(); const p: any = {};
          keys.forEach((k) => { if (x[k] !== undefined && x[k] !== '') p[k] = x[k]; });
          b.set(doc(db, 'ministries', c.ministry.id, 'private', d.id), p, { merge: true });
          b.update(d.ref, { civil: deleteField(), address: deleteField(), joined: deleteField(), baptized: deleteField(), notes: deleteField() });
        });
        await b.commit();
      }
      flash(todo.length + ' cadastro(s) protegido(s).');
    } catch { flash('Não foi possível proteger os dados. Tente de novo.'); }
  };
  const renewInvite = async () => {
    if (c.ministry.inviteCode && !confirmar('Renovar o código? O código e o link atuais deixam de funcionar.')) return;
    try {
      const code = doc(collection(db, 'invites')).id;
      const b = writeBatch(db);
      if (c.ministry.inviteCode) b.delete(doc(db, 'invites', c.ministry.inviteCode));
      b.set(doc(db, 'invites', code), { ministryId: c.ministry.id, createdBy: c.user.uid, createdAt: serverTimestamp() });
      b.update(doc(db, 'ministries', c.ministry.id), { inviteCode: code });
      await b.commit();
      flash('Novo código gerado.');
    } catch { flash('Não foi possível gerar o código.'); }
  };
  const revokeInvite = async () => {
    if (!c.ministry.inviteCode || !confirmar('Revogar o convite? Ninguém mais entra com o código ou link atual.')) return;
    try {
      const b = writeBatch(db);
      b.delete(doc(db, 'invites', c.ministry.inviteCode));
      b.update(doc(db, 'ministries', c.ministry.id), { inviteCode: deleteField() });
      await b.commit();
      flash('Convite revogado.');
    } catch { flash('Não foi possível revogar.'); }
  };
  const backup = async () => {
    if (Platform.OS !== 'web') return;
    try {
      const out: any = { exportadoEm: new Date().toISOString(), ministerio: { id: c.ministry.id, nome: c.ministry.name } };
      for (const sub of SUBS) {
        const snap = await getDocs(collection(db, 'ministries', c.ministry.id, sub));
        out[sub] = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
      a.download = 'backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      flash('Backup baixado. Guarde em local seguro: contém dados pessoais.');
    } catch { flash('Não foi possível gerar o backup.'); }
  };
  const purge = async () => { if (!confirmar('Apagar todas as escalas que já passaram?')) return; try { const n = await clearPast(c.ministry.id); flash(`${n} escala(s) antiga(s) apagada(s).`); } catch { flash('Não foi possível apagar.'); } };
  const wipeAll = async () => {
    setBusy(true);
    try { if (c.ministry.inviteCode) await deleteDoc(doc(db, 'invites', c.ministry.inviteCode)).catch(() => {}); await deleteMinistry(c.ministry.id); setDel(false); setTyped(''); c.select(null); c.go('inicio'); }
    catch (e: any) { flash(e.code === 'permission-denied' ? 'Sem permissão para apagar.' : 'Erro ao apagar o ministério.'); }
    finally { setBusy(false); }
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {[['Pessoas', c.members.length, 'people-outline'], ['Com conta', withAcc, 'checkmark-circle-outline'], ['Sem conta', c.members.length - withAcc, 'person-outline'], ['Áreas', c.networks.length, 'git-network-outline']].map(([l, v, ic]: any) => (
          <View key={l} style={{ flexGrow: 1, flexBasis: 120, marginRight: 10, marginBottom: 10, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center' }}>
            <Icon name={ic} color={t.ac} size={22} style={{ marginRight: 10 }} />
            <View><Text style={{ color: t.ink, fontSize: 20, fontWeight: '800' }}>{v}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{l}</Text></View>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 6 }}>
        <Chip icon="person-add-outline" text={editing ? 'Editando membro' : 'Cadastrar membro'} on={tab === 'cad'} onPress={() => setTab('cad')} />
        <Chip icon="people-outline" text="Pessoas" on={tab === 'pes'} onPress={() => setTab('pes')} />
        <Chip icon="business-outline" text="Ministério" on={tab === 'min'} onPress={() => setTab('min')} />
        <Chip icon={'cloud-upload-outline'} text={'Importar planilha'} on={tab === 'imp'} onPress={() => setTab('imp')} />
        <Chip icon={'options-outline'} text={'Regras de escala'} on={tab === 'reg'} onPress={() => setTab('reg')} />
        <Chip icon={'link-outline'} text={'Cadastro por link'} on={tab === 'lnk'} onPress={() => setTab('lnk')} />
      </View>
      <PendingBanner c={c} hide={tab === 'lnk'} onOpen={() => setTab('lnk')} />
      {!!msg && <Text style={{ color: t.ok, fontWeight: '700', marginVertical: 6 }}>{msg}</Text>}

      {tab === 'imp' && <Importar c={c} />}
      {tab === 'reg' && <Regras c={c} />}
      {tab === 'lnk' && <LinkCadastro c={c} />}
      {tab === 'cad' && <Form c={c} editing={editing} onDone={() => { setEditing(null); setTab('pes'); }} />}

      {tab === 'pes' && (
        <View>
          <TextField value={q} onChangeText={setQ} placeholder="Buscar por nome, e-mail ou função" />
          {list.length === 0 ? <Empty icon="people-outline" text="Nenhuma pessoa encontrada." /> : list.map((m: Member) => {
            const u = muid(m);
            const isAdm = !!u && admins.includes(u);
            const self = !!u && u === c.user.uid;
            const fs = funcs(m);
            return (
              <Card key={m.id} style={{ padding: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                  <Avatar name={m.name} size={44} />
                  <View style={{ flex: 1, minWidth: 180, marginLeft: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                      <Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}{self ? ' (você)' : ''}</Text>
                      {isAdm && <Pill text="Administrador" color={t.acx} bg={t.ac} />}
                      <Pill text={u ? 'Com conta' : 'Sem conta'} />
                    </View>
                    <Text style={{ color: t.mut, fontSize: 13 }}>{fs.length ? fs.slice(0, 3).join(' · ') : 'Sem função definida'}</Text>
                    {!!m.email && <Text style={{ color: t.mut, fontSize: 12 }}>{m.email}</Text>}
                    {!!m.phone && <Text style={{ color: t.mut, fontSize: 12 }}>{m.phone}</Text>}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    <Btn small kind="ghost" icon="create-outline" title="Editar" onPress={() => { setEditing(m); setTab('cad'); }} />
                    <Btn small kind="ghost" icon="person-outline" title="Perfil" onPress={() => c.openProfile(m.id)} />
                    {!isAdm && !self && <Btn small kind="danger" icon="trash-outline" title="Excluir" onPress={() => { if (confirmar(`Excluir ${m.name}? Ela será retirada de todas as escalas. Esta ação não pode ser desfeita.`)) removeMember(c.ministry, m).then(() => flash(`${m.name} foi excluído(a).`)).catch(() => flash('Não foi possível excluir.')); }} />}
                  </View>
                </View>
                {(isAdm || self) && <Text style={{ color: t.mut, fontSize: 11, marginTop: 6 }}>{self ? 'Para sair do ministério, use o seu perfil.' : 'Remova o cargo de administrador (no perfil) antes de excluir.'}</Text>}
              </Card>
            );
          })}
          <Btn icon="person-add-outline" title="Cadastrar novo membro" onPress={() => { setEditing(null); setTab('cad'); }} />
        </View>
      )}

      {tab === 'min' && (
        <View>
          <Card>
            <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800', marginBottom: 10 }}>Dados do ministério</Text>
            <TextField label="Nome" value={name} onChangeText={setName} autoCapitalize="words" />
            <Btn icon="save-outline" title="Salvar nome" onPress={rename} />
            <Text style={{ color: t.mut, marginTop: 14, fontSize: 13 }}>Código de convite antigo (não é mais necessário: o acesso agora é pelo e-mail cadastrado):</Text>
            <Text selectable style={{ color: t.ac, fontWeight: '700', marginVertical: 4 }}>{c.ministry.inviteCode || 'ainda não gerado'}</Text>
            {Platform.OS === 'web' && <Btn small kind="ghost" icon="copy-outline" title={copied ? 'Copiado ✓' : 'Copiar código'} onPress={copy} />}
            <Btn small icon="refresh-outline" title={c.ministry.inviteCode ? 'Renovar código' : 'Gerar código'} onPress={renewInvite} />
            {!!c.ministry.inviteCode && <Btn small kind="danger" icon="close-circle-outline" title="Revogar" onPress={revokeInvite} />}
          </Card>
          <Card>
            <Text style={{ color: t.ink, fontSize: 18, fontWeight: '800', marginBottom: 6 }}>Manutenção</Text>
            <Text style={{ color: t.mut, fontSize: 13 }}>Apague escalas de datas anteriores a hoje para deixar o app mais leve.</Text>
            <Btn kind="ghost" icon="trash-bin-outline" title="Limpar escalas antigas" onPress={purge} />
            <Btn kind="ghost" icon="git-network-outline" title="Gerenciar áreas" onPress={() => c.go('redes')} />
          </Card>
          <Card style={{ borderColor: ALERT_RED, borderWidth: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}><Icon name="warning" color={ALERT_RED} /><Text style={{ color: ALERT_RED, fontSize: 18, fontWeight: '800', marginLeft: 8 }}>Zona de perigo</Text></View>
            <Text style={{ color: t.ink, fontSize: 13 }}>Apagar o ministério remove para sempre todas as pessoas, redes, escalas, avisos, indisponibilidades e mensagens. As contas de login das pessoas continuam existindo.</Text>
            <Btn kind="danger" icon="trash-outline" title="Apagar este ministério" onPress={() => { setTyped(''); setDel(true); }} />
          </Card>
        </View>
      )}

      <Sheet visible={del} title="Apagar ministério" onClose={() => setDel(false)}>
        <View style={{ backgroundColor: ALERT_RED, borderRadius: 14, padding: 12, marginBottom: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>Esta ação não pode ser desfeita.</Text>
          <Text style={{ color: '#fff', fontSize: 13, marginTop: 4 }}>Todos os dados de “{c.ministry.name}” serão apagados.</Text>
        </View>
        <TextField label={`Para confirmar, digite o nome: ${c.ministry.name}`} value={typed} onChangeText={setTyped} autoCapitalize="none" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Btn kind="danger" icon="trash-outline" title={busy ? 'Apagando...' : 'Apagar definitivamente'} disabled={busy || typed.trim() !== c.ministry.name} onPress={wipeAll} />
          <Btn kind="ghost" title="Cancelar" onPress={() => setDel(false)} />
        </View>
      </Sheet>
    </View>
  );
}