import { useMemo, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { collection, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Avatar, Btn, Card, Chip, Empty, Icon, ListGroup, ListRow, Pill, SegTabs, Sheet, TextField, useT } from '../ui';
import { CATALOG, Member, Network, funcs, leadersOf, muid, setAdmin, useList } from '../data';
import { confirmar, toast } from '../extra';
import { Regras } from './Regras';
import { LinkCadastro } from './LinkCadastro';
import { Importar } from './Extras';

const norm = (s: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function FnRow({ name, people, open, onToggle, onOpen }: any) {
  const t = useT();
  return (
    <View style={{ borderBottomWidth: 1, borderColor: t.line }}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ color: t.ink, fontWeight: '700', flex: 1 }}>{name}</Text>
        <Pill text={String(people.length)} />
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={t.mut} style={{ marginLeft: 8 }} />
      </Pressable>
      {open && (
        <View style={{ paddingBottom: 8 }}>
          {people.map((m: Member) => (
            <Pressable key={m.id} onPress={() => onOpen(m)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingLeft: 8 }}>
              <Avatar name={m.name} size={30} /><Text style={{ color: t.ink, flex: 1 }}>{m.name}</Text><Icon name="chevron-forward" size={16} color={t.mut} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function MinisterioV2(c: any) {
  const t = useT();
  const mid = c.ministry.id;
  const members: Member[] = c.members;
  const networks: Network[] = c.networks;
  const admins: string[] = leadersOf(c.ministry);
  const [tab, setTab] = useState('info');
  const [sheet, setSheet] = useState('');
  const [q, setQ] = useState('');
  const [flt, setFlt] = useState('all');
  const [more, setMore] = useState(50);
  const [openFn, setOpenFn] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState<string>(c.ministry.name);
  const apps = useList<any>(c.isAdmin ? () => collection(db, 'ministries', mid, 'applications') : null, [mid, c.isAdmin]);

  const isAdm = (m: Member) => { const u = muid(m); return !!u && admins.includes(u); };
  const withAcc = members.filter((m) => !!muid(m)).length;
  const adminMembers = members.filter(isAdm);
  const byFn = useMemo(() => {
    const mp = new Map<string, Member[]>();
    members.forEach((m) => funcs(m).forEach((f) => mp.set(f, [...(mp.get(f) || []), m])));
    return mp;
  }, [members]);
  const noFn = members.filter((m) => funcs(m).length === 0);
  const known = new Set(CATALOG.flatMap((g) => g.items));
  const custom = Array.from(byFn.keys()).filter((f) => !known.has(f)).sort();

  const list = members
    .filter((m) => norm(m.name + ' ' + funcs(m).join(' ')).includes(norm(q)))
    .filter((m) => flt === 'all' || (flt === 'acc' && !!muid(m)) || (flt === 'noacc' && !muid(m)) || (flt === 'adm' && isAdm(m)))
    .sort((a, b) => a.name.localeCompare(b.name));

  const saveName = async () => {
    if (!name.trim()) return;
    await updateDoc(doc(db, 'ministries', mid), { name: name.trim().slice(0, 120) }).then(() => { toast('Nome atualizado.'); setEditing(false); }).catch(() => toast('Não foi possível salvar.'));
  };
  const addAdmin = (m: Member) => {
    const u = muid(m);
    if (!u || !confirmar('Tornar ' + m.name + ' administrador? Ele poderá gerenciar tudo no ministério.')) return;
    setAdmin(c.ministry, u, true).then(() => toast(m.name + ' agora é administrador.')).catch(() => toast('Não foi possível alterar.'));
  };
  const rmAdmin = (m: Member) => {
    const u = muid(m);
    if (!u) return;
    if (admins.length <= 1) { toast('O ministério precisa ter ao menos um administrador.'); return; }
    if (!confirmar('Remover ' + m.name + ' da administração?')) return;
    setAdmin(c.ministry, u, false).then(() => toast('Administrador removido.')).catch(() => toast('Não foi possível alterar.'));
  };
  const openPerson = (m: Member) => { setSheet(''); c.openProfile(m.id); };
  const invite = () => { if (Platform.OS === 'web') window.dispatchEvent(new Event('cresgate-invite')); };
  const close = () => setSheet('');

  const candidates = members.filter((m) => !!muid(m) && !isAdm(m));

  return (
    <View>
      <SegTabs value={tab} onChange={setTab} items={[['info', 'Informações'], ['mem', 'Membros  ' + members.length]]} />
      <View style={{ height: 14 }} />

      {tab === 'info' && (
        <View>
          <Card style={{ padding: 20 }}>
            {editing ? (
              <View>
                <TextField label="Nome do ministério" value={name} onChangeText={setName} autoCapitalize="words" />
                <View style={{ flexDirection: 'row' }}><Btn small icon="save-outline" title="Salvar" onPress={saveName} /><Btn small kind="ghost" title="Cancelar" onPress={() => setEditing(false)} /></View>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                <Avatar name={c.ministry.name} size={56} />
                <View style={{ flex: 1, marginLeft: 6, minWidth: 180 }}>
                  <Text style={{ color: t.ink, fontSize: 22, fontWeight: '800' }}>{c.ministry.name}</Text>
                  <Text style={{ color: t.mut }}>{members.length} pessoas · {withAcc} com acesso · {networks.length} áreas</Text>
                </View>
                {c.isAdmin && <Btn small kind="ghost" icon="create-outline" title="Editar" onPress={() => { setName(c.ministry.name); setEditing(true); }} />}
              </View>
            )}
          </Card>

          {c.isAdmin && (
            <ListGroup>
              <ListRow icon="person-add-outline" title="Convidar membros" sub="Enviar o link de acesso pelo WhatsApp" onPress={invite} />
            </ListGroup>
          )}

          <ListGroup>
            <ListRow icon="git-network-outline" title="Áreas" sub={networks.length + ' área(s) e suas equipes'} onPress={() => c.go('redes')} />
            <ListRow icon="ribbon-outline" title="Funções" sub="Quem exerce cada função" onPress={() => setSheet('fn')} />
            <ListRow icon="shield-checkmark-outline" title="Administradores" sub={adminMembers.length + ' administrador(es)'} onPress={() => setSheet('adm')} />
            {c.isAdmin && <ListRow icon="options-outline" title="Regras de escala" sub="Tipos de área, antecedência e limites" onPress={() => setSheet('reg')} />}
          </ListGroup>

          {c.isAdmin && (
            <ListGroup>
              <ListRow icon="link-outline" title="Cadastro por link" sub="Receber cadastros de novos membros" right={apps.length > 0 ? <Pill text={apps.length + ' pendente(s)'} color="#fff" bg="#C62828" /> : null} onPress={() => setSheet('lnk')} />
              <ListRow icon="cloud-upload-outline" title="Importar planilha" sub="Cadastrar várias pessoas de uma vez" onPress={() => setSheet('imp')} />
              <ListRow icon="people-outline" title="Cadastrar e editar pessoas" sub="Dados, funções e áreas de cada pessoa" onPress={() => c.go('admin')} />
            </ListGroup>
          )}
        </View>
      )}

      {tab === 'mem' && (
        <View>
          <TextField value={q} onChangeText={(v: string) => { setQ(v); setMore(50); }} placeholder="Buscar por nome ou função" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {([['all', 'Todos'], ['acc', 'Com conta'], ['noacc', 'Sem conta'], ['adm', 'Administradores']] as [string, string][]).map(([k, l]) => <Chip key={k} text={l} on={flt === k} onPress={() => { setFlt(k); setMore(50); }} />)}
            {c.isAdmin && <View style={{ marginLeft: 'auto' }}><Btn small icon="person-add-outline" title="Nova pessoa" onPress={() => c.go('admin')} /></View>}
          </View>
          <Text style={{ color: t.mut, fontSize: 12, marginVertical: 6 }}>{list.length} pessoa(s)</Text>
          {list.length === 0 ? <Empty title="Ninguém encontrado" icon="people-outline" text="Ajuste a busca ou o filtro." /> : (
            <ListGroup>
              {list.slice(0, more).map((m) => {
                const u = muid(m);
                const fs = funcs(m);
                return (
                  <Pressable key={m.id} onPress={() => c.openProfile(m.id)} accessibilityRole="button" accessibilityLabel={m.name}
                    style={({ pressed }: any) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 20, backgroundColor: pressed ? t.chip : 'transparent' })}>
                    <Avatar name={m.name} size={46} />
                    <View style={{ flex: 1, marginLeft: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                        <Text style={{ color: t.ink, fontWeight: '800', fontSize: 16 }}>{m.name}{m.id === (c.me && c.me.id) ? ' (você)' : ''}</Text>
                        {isAdm(m) && <Pill text="Administrador" color={t.acx} bg={t.ac} />}
                        {!u && <Pill text="Sem conta" />}
                      </View>
                      <Text numberOfLines={1} style={{ color: t.mut, fontSize: 13 }}>{fs.length ? fs.join(' · ') : 'Sem função definida'}</Text>
                    </View>
                    <Icon name="chevron-forward" size={18} color={t.mut} />
                  </Pressable>
                );
              })}
              {list.length > more && <Btn small kind="ghost" title={'Mostrar mais (' + (list.length - more) + ')'} onPress={() => setMore(more + 50)} />}
            </ListGroup>
          )}
        </View>
      )}

      <Sheet visible={sheet === 'fn'} title="Funções" onClose={close}>
        <Text style={{ color: t.mut, fontSize: 13, marginBottom: 6 }}>Toque em uma função para ver quem a exerce. Para mudar as funções de alguém, edite a pessoa em Cadastrar e editar pessoas.</Text>
        {CATALOG.map((g) => {
          const items = g.items.filter((f) => (byFn.get(f) || []).length > 0);
          if (!items.length) return null;
          return (
            <View key={g.group} style={{ marginTop: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name={g.icon} size={16} color={t.ac} /><Text style={{ color: t.ink, fontWeight: '800', marginLeft: 6 }}>{g.group}</Text></View>
              {items.map((f) => <FnRow key={f} name={f} people={byFn.get(f) || []} open={openFn === f} onToggle={() => setOpenFn(openFn === f ? '' : f)} onOpen={openPerson} />)}
            </View>
          );
        })}
        {custom.length > 0 && (
          <View style={{ marginTop: 10 }}>
            <Text style={{ color: t.ink, fontWeight: '800' }}>Outras funções</Text>
            {custom.map((f) => <FnRow key={f} name={f} people={byFn.get(f) || []} open={openFn === f} onToggle={() => setOpenFn(openFn === f ? '' : f)} onOpen={openPerson} />)}
          </View>
        )}
        {byFn.size === 0 && <Text style={{ color: t.mut, marginTop: 10 }}>Nenhuma função cadastrada ainda.</Text>}
        {noFn.length > 0 && <View style={{ marginTop: 10 }}><FnRow name="Sem função definida" people={noFn} open={openFn === '__none'} onToggle={() => setOpenFn(openFn === '__none' ? '' : '__none')} onOpen={openPerson} /></View>}
      </Sheet>

      <Sheet visible={sheet === 'adm'} title="Administradores" onClose={close}>
        <Text style={{ color: t.mut, fontSize: 13, marginBottom: 8 }}>Administradores gerenciam tudo no ministério. Líderes de área criam as escalas só da própria área.</Text>
        {adminMembers.length === 0 && <Text style={{ color: t.mut }}>Nenhum administrador listado.</Text>}
        {adminMembers.map((m) => (
          <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 60, borderBottomWidth: 1, borderColor: t.line, flexWrap: 'wrap' }}>
            <Avatar name={m.name} size={40} />
            <View style={{ flex: 1, marginLeft: 4, minWidth: 140 }}><Text style={{ color: t.ink, fontWeight: '700' }}>{m.name}{muid(m) === c.user.uid ? ' (você)' : ''}</Text><Text style={{ color: t.mut, fontSize: 12 }}>{funcs(m).join(' · ') || 'Administrador'}</Text></View>
            {c.isAdmin && <Btn small kind="danger" title="Remover" onPress={() => rmAdmin(m)} />}
          </View>
        ))}
        {c.isAdmin && (
          <View style={{ marginTop: 14 }}>
            <Text style={{ color: t.ink, fontWeight: '800', marginBottom: 6 }}>Adicionar administrador</Text>
            {candidates.length === 0 ? <Text style={{ color: t.mut }}>Só pessoas que já entraram no app (têm conta) podem ser administradoras.</Text> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{candidates.map((m) => <Chip key={m.id} text={m.name} onPress={() => addAdmin(m)} />)}</View>
            )}
          </View>
        )}
        <View style={{ marginTop: 14 }}>
          <Text style={{ color: t.ink, fontWeight: '800', marginBottom: 6 }}>Líderes de área</Text>
          {networks.every((n) => !(n.leaderUids || []).length) && <Text style={{ color: t.mut }}>Nenhuma área tem líder definido ainda.</Text>}
          {networks.filter((n) => (n.leaderUids || []).length > 0).map((n) => {
            const ls = members.filter((m) => !!muid(m) && (n.leaderUids || []).includes(muid(m)));
            return <Text key={n.id} style={{ color: t.ink, marginBottom: 4 }}><Text style={{ fontWeight: '700' }}>{n.name}: </Text>{ls.map((m) => m.name).join(', ')}</Text>;
          })}
          <Btn small kind="ghost" icon="git-network-outline" title="Definir líderes nas áreas" onPress={() => { close(); c.go('redes'); }} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'reg'} title="Regras de escala" onClose={close}><Regras c={c} /></Sheet>
      <Sheet visible={sheet === 'lnk'} title="Cadastro por link" onClose={close}><LinkCadastro c={c} /></Sheet>
      <Sheet visible={sheet === 'imp'} title="Importar planilha" onClose={close}><Importar c={c} /></Sheet>
    </View>
  );
}