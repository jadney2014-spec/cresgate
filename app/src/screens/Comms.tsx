import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { addDoc, collection, deleteDoc, doc, limit, orderBy, query, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Btn, Card, Chip, DateField, Empty, Icon, Pill, TextField, useT } from '../ui';
import { Network, fmtDate, todayStr, useList } from '../data';
import { addDays, confirmar, shareNative, toast } from '../extra';

// Versao usada no botao "Ler na Biblia". Troque se preferir outra (ex.: NVI-PT, ARA).
const BIBLE_VERSION = 'ARC';
export const bibleUrl = (ref: string) => 'https://www.biblegateway.com/passage/?search=' + encodeURIComponent(ref) + '&version=' + BIBLE_VERSION;

// Sugestoes automaticas: so a referencia, o tema e uma pergunta de reflexao (texto biblico nao incluido por causa de direitos autorais).
const DAILY: [string, string, string][] = [
  ['Salmos 23:1', 'O Pastor que cuida', 'Em que área da sua vida você precisa descansar no cuidado de Deus hoje?'],
  ['Josué 1:9', 'Coragem', 'Que passo você vem adiando por medo? Entregue-o a Deus em oração.'],
  ['Provérbios 3:5-6', 'Confiança', 'Em qual decisão você tem confiado só no próprio entendimento?'],
  ['Isaías 41:10', 'Não tema', 'O que tem roubado a sua paz? Conte isso a Deus agora.'],
  ['Filipenses 4:6-7', 'Paz no lugar da ansiedade', 'Transforme uma preocupação de hoje em um pedido de oração.'],
  ['Filipenses 4:13', 'Força para servir', 'Onde você precisa de forças para servir esta semana?'],
  ['Romanos 8:28', 'Deus no controle', 'Que situação difícil você precisa entregar nas mãos de Deus?'],
  ['Romanos 12:1-2', 'Mente renovada', 'Que hábito ou pensamento precisa ser renovado em você?'],
  ['Jeremias 29:11', 'Planos de Deus', 'Quais planos você precisa entregar a Deus hoje?'],
  ['Mateus 6:33', 'Reino em primeiro lugar', 'O que tem ocupado o primeiro lugar na sua semana?'],
  ['Mateus 11:28-30', 'Descanso em Jesus', 'Onde você está cansado e precisa ir a Jesus?'],
  ['João 3:16', 'O amor de Deus', 'Como você pode mostrar esse amor a alguém hoje?'],
  ['João 15:5', 'Permanecer em Cristo', 'O que ajuda você a permanecer perto de Jesus?'],
  ['João 14:27', 'A paz que Cristo dá', 'Onde você precisa receber a paz de Cristo hoje?'],
  ['Salmos 46:1', 'Refúgio e força', 'Em quem você tem buscado refúgio nas dificuldades?'],
  ['Salmos 119:105', 'A Palavra que guia', 'Que decisão você precisa levar à luz da Palavra?'],
  ['Salmos 121:1-2', 'De onde vem o socorro', 'Que ajuda você precisa pedir ao Senhor hoje?'],
  ['Salmos 27:1', 'Luz e salvação', 'De que você tem medo? Lembre-se de quem caminha com você.'],
  ['Salmos 37:5', 'Entregar o caminho', 'Que caminho você precisa entregar ao Senhor?'],
  ['Salmos 91:1-2', 'Abrigo no Altíssimo', 'O que significa habitar no abrigo de Deus nesta semana?'],
  ['Salmos 139:13-14', 'Feitos com cuidado', 'Como você pode agradecer a Deus por quem você é?'],
  ['Salmos 34:8', 'Provar e ver', 'Quando foi a última vez que você experimentou a bondade de Deus?'],
  ['Salmos 100:4-5', 'Gratidão', 'Pelo que você pode agradecer a Deus hoje?'],
  ['Isaías 40:31', 'Forças renovadas', 'Onde você precisa esperar no Senhor e renovar as forças?'],
  ['Isaías 26:3', 'Paz perfeita', 'O que pode ajudar sua mente a firmar-se em Deus hoje?'],
  ['Provérbios 16:3', 'Entregue os seus planos', 'Que projeto você precisa colocar nas mãos de Deus?'],
  ['Provérbios 22:6', 'Instruir com amor', 'Que exemplo você tem dado a quem aprende com você?'],
  ['Provérbios 27:17', 'Crescer juntos', 'Quem tem ajudado você a crescer na fé? E a quem você pode ajudar?'],
  ['Eclesiastes 3:1', 'Tempo certo', 'Que tempo de vida você está atravessando e o que Deus ensina nele?'],
  ['Lamentações 3:22-23', 'Misericórdias novas', 'Que recomeço Deus oferece a você nesta manhã?'],
  ['Miquéias 6:8', 'O que Deus pede', 'Como praticar justiça, misericórdia e humildade esta semana?'],
  ['Gálatas 5:22-23', 'Fruto do Espírito', 'Qual fruto do Espírito você mais precisa cultivar agora?'],
  ['Gálatas 6:9', 'Não desanimar', 'Em qual bem você está cansado de fazer? Peça forças.'],
  ['Efésios 2:8-9', 'Salvos pela graça', 'Como viver hoje com gratidão pela graça recebida?'],
  ['Efésios 4:32', 'Bondade e perdão', 'A quem você precisa oferecer bondade ou perdão?'],
  ['Colossenses 3:23', 'Trabalho para o Senhor', 'Como fazer a sua tarefa de hoje como para o Senhor?'],
  ['1 Coríntios 13:4-7', 'O caminho do amor', 'Qual característica do amor você precisa praticar mais?'],
  ['1 Coríntios 15:58', 'Firmes no serviço', 'Que serviço parece pequeno, mas tem valor para Deus?'],
  ['2 Coríntios 5:17', 'Nova criação', 'O que em você já foi renovado por Cristo? Agradeça.'],
  ['2 Coríntios 12:9', 'Graça suficiente', 'Em qual fraqueza você precisa da graça de Deus?'],
  ['Hebreus 11:1', 'O que é fé', 'Que passo de fé Deus tem pedido de você?'],
  ['Hebreus 12:1-2', 'Olhar para Jesus', 'O que precisa ser deixado para trás para correr com perseverança?'],
  ['Tiago 1:5', 'Pedir sabedoria', 'Que decisão exige sabedoria de Deus agora?'],
  ['Tiago 4:8', 'Aproximar-se de Deus', 'Como se aproximar de Deus hoje, de forma prática?'],
  ['1 Pedro 5:7', 'Lançar as ansiedades', 'Que ansiedade você precisa lançar sobre Ele hoje?'],
  ['1 João 4:19', 'Amar porque fomos amados', 'Quem precisa receber o seu amor hoje?'],
  ['1 Tessalonicenses 5:16-18', 'Alegria e gratidão', 'Como cultivar alegria, oração e gratidão ao longo do dia?'],
  ['2 Timóteo 1:7', 'Espírito de poder e amor', 'Onde você precisa agir com ousadia e amor?'],
  ['Mateus 5:16', 'Brilhe a sua luz', 'Como as suas atitudes de hoje podem apontar para Deus?'],
  ['Mateus 28:19-20', 'Ide e fazei discípulos', 'Quem você pode encorajar na fé esta semana?'],
  ['Marcos 12:30-31', 'O maior mandamento', 'Como amar a Deus e ao próximo na prática hoje?'],
  ['Deuteronômio 31:6', 'Seja forte e corajoso', 'De que lugar de medo Deus está chamando você a avançar?'],
  ['Romanos 15:13', 'O Deus da esperança', 'Em que área você precisa de esperança renovada?'],
  ['Lucas 6:31', 'A regra de ouro', 'Como tratar hoje alguém do jeito que você gostaria de ser tratado?'],
];

const dayNum = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, dd) / 864e5); };

export function wordFor(date: string, docs: any[]) {
  const o = (docs || []).find((x: any) => x.date === date);
  if (o) return { ref: String(o.ref || ''), theme: '', text: String(o.text || ''), reflection: String(o.reflection || ''), manual: true };
  const e = DAILY[dayNum(date) % DAILY.length];
  return { ref: e[0], theme: e[1], text: '', reflection: e[2], manual: false };
}

export function useDailyDocs(mid: string | null) {
  return useList<any>(mid ? () => query(collection(db, 'ministries', mid, 'dailyWord'), orderBy('date', 'desc'), limit(120)) : null, [mid]);
}

export const audLabel = (a: any) => (a.audience === 'leaders' ? 'Só líderes' : a.audience === 'network' ? (a.networkName || 'Uma área') : 'Toda a igreja');

// Visibilidade por publico (organizacao da tela; o bloqueio real por area entra na etapa de perfis).
export function canSeeAnn(a: any, x: { isAdmin: boolean; me: any; networks: Network[]; user: any }) {
  if (!a.audience || a.audience === 'all') return true;
  if (x.isAdmin) return true;
  const led = x.networks.filter((n) => (n.leaderUids || []).includes(x.user.uid));
  if (a.audience === 'leaders') return led.length > 0;
  if (a.audience === 'network') return (x.me?.networkIds || []).includes(a.networkId) || led.some((n) => n.id === a.networkId);
  return false;
}

const annTime = (a: any) => (a.createdAt && a.createdAt.toDate ? a.createdAt.toDate().getTime() : Date.now());

export function PalavraCard({ c }: any) {
  const t = useT();
  const docs = useDailyDocs(c.ministry ? c.ministry.id : null);
  const w = wordFor(todayStr(), docs);
  return (
    <Pressable onPress={() => c.go('palavra')} accessibilityRole="button" accessibilityLabel={'Palavra do dia: ' + w.ref}
      style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, padding: 16, marginTop: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Icon name="book-outline" size={18} color={t.ac} style={{ marginRight: 6 }} />
        <Text style={{ color: t.ac, fontWeight: '800', fontSize: 12, textTransform: 'uppercase' }}>Palavra do dia</Text>
        <Icon name="chevron-forward" size={16} color={t.mut} style={{ marginLeft: 'auto' }} />
      </View>
      <Text style={{ color: t.ink, fontSize: 20, fontWeight: '800', marginTop: 6 }}>{w.ref}</Text>
      {!!w.text && <Text numberOfLines={3} style={{ color: t.ink, marginTop: 4 }}>{w.text}</Text>}
      {!!w.reflection && <Text numberOfLines={2} style={{ color: t.mut, marginTop: 4, fontSize: 13 }}>{w.reflection}</Text>}
    </Pressable>
  );
}

export function Palavra(c: any) {
  const t = useT();
  const mid = c.ministry.id;
  const docs = useDailyDocs(mid);
  const [date, setDate] = useState(todayStr());
  const [ref, setRef] = useState('');
  const [text, setText] = useState('');
  const [refl, setRefl] = useState('');
  const w = wordFor(date, docs);
  const today = todayStr();
  useEffect(() => {
    const o = docs.find((x: any) => x.date === date);
    setRef(o ? String(o.ref || '') : ''); setText(o ? String(o.text || '') : ''); setRefl(o ? String(o.reflection || '') : '');
  }, [date, docs.length]);

  const save = async () => {
    if (!ref.trim()) { toast('Informe a passagem (ex.: Salmos 23:1).'); return; }
    await setDoc(doc(db, 'ministries', mid, 'dailyWord', date), { date, ref: ref.trim().slice(0, 80), text: text.trim().slice(0, 1500), reflection: refl.trim().slice(0, 500), authorUid: c.user.uid, updatedAt: serverTimestamp() })
      .then(() => toast('Palavra salva para ' + fmtDate(date) + '.')).catch(() => toast('Não foi possível salvar.'));
  };
  const clear = async () => {
    if (!confirmar('Voltar para a sugestão automática deste dia?')) return;
    await deleteDoc(doc(db, 'ministries', mid, 'dailyWord', date)).then(() => toast('Voltou ao automático.')).catch(() => toast('Não foi possível remover.'));
  };
  const upcoming = docs.filter((x: any) => x.date >= today).sort((a: any, b: any) => a.date.localeCompare(b.date)).slice(0, 10);
  const share = () => shareNative(w.ref + (w.text ? '\n\n' + w.text : '') + (w.reflection ? '\n\n' + w.reflection : '') + '\n\n' + c.ministry.name, 'Palavra do dia');

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
        <Btn small kind="ghost" icon="chevron-back" title="Anterior" onPress={() => setDate(addDays(date, -1))} />
        <Btn small kind={date === today ? 'solid' : 'ghost'} title="Hoje" onPress={() => setDate(today)} />
        <Btn small kind="ghost" icon="chevron-forward" title="Próximo" onPress={() => setDate(addDays(date, 1))} />
      </View>
      <Card style={{ marginTop: 10 }}>
        <Text style={{ color: t.mut, fontSize: 12, textTransform: 'capitalize' }}>{fmtDate(date, true)}</Text>
        <Text style={{ color: t.ink, fontSize: 28, fontWeight: '800', marginTop: 4 }}>{w.ref}</Text>
        {!!w.theme && <Pill text={w.theme} />}
        {!!w.text && <Text selectable style={{ color: t.ink, fontSize: 17, lineHeight: 26, marginTop: 12 }}>{w.text}</Text>}
        {!!w.reflection && (
          <View style={{ backgroundColor: t.chip, borderRadius: 14, padding: 12, marginTop: 12 }}>
            <Text style={{ color: t.ac, fontWeight: '800', fontSize: 12 }}>PARA REFLETIR</Text>
            <Text style={{ color: t.ink, marginTop: 2 }}>{w.reflection}</Text>
          </View>
        )}
        {!w.text && <Text style={{ color: t.mut, fontSize: 12, marginTop: 10 }}>Toque em “Ler na Bíblia” para ver o texto da passagem.</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          <Btn icon="open-outline" title="Ler na Bíblia" onPress={() => { try { window.open(bibleUrl(w.ref), '_blank'); } catch {} }} />
          <Btn kind="ghost" icon="share-social-outline" title="Compartilhar" onPress={share} />
        </View>
      </Card>

      {c.isAdmin && (
        <Card>
          <Text style={{ color: t.ink, fontSize: 17, fontWeight: '800' }}>Editar a palavra de {fmtDate(date)}</Text>
          <Text style={{ color: t.mut, fontSize: 12, marginBottom: 8 }}>{w.manual ? 'Este dia tem uma palavra publicada por você.' : 'Hoje o app usa a sugestão automática. Publique abaixo para substituí-la.'}</Text>
          <DateField label="Data" value={date} onChange={(v: string) => { if (/^\d{4}-\d{2}-\d{2}$/.test(v)) setDate(v); }} />
          <TextField label="Passagem *" value={ref} onChangeText={setRef} placeholder="Ex.: Salmos 23:1-3" autoCapitalize="sentences" />
          <TextField label="Texto (opcional)" value={text} onChangeText={setText} multiline numberOfLines={4} autoCapitalize="sentences" hint="Cole só texto de traduções que você tem direito de usar (ex.: domínio público)." />
          <TextField label="Reflexão (opcional)" value={refl} onChangeText={setRefl} multiline numberOfLines={3} autoCapitalize="sentences" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Btn icon="save-outline" title="Publicar neste dia" onPress={save} />
            {w.manual && <Btn kind="danger" icon="refresh-outline" title="Voltar ao automático" onPress={clear} />}
          </View>
          {upcoming.length > 0 && (
            <View style={{ marginTop: 12 }}>
              <Text style={{ color: t.mut, fontWeight: '700', fontSize: 12 }}>AGENDADAS</Text>
              {upcoming.map((x: any) => (
                <Pressable key={x.id} onPress={() => setDate(x.date)} style={{ flexDirection: 'row', minHeight: 44, alignItems: 'center' }}>
                  <Text style={{ color: t.ink, flex: 1 }}>{fmtDate(x.date)} · {x.ref}</Text><Icon name="chevron-forward" size={16} color={t.mut} />
                </Pressable>
              ))}
            </View>
          )}
        </Card>
      )}
    </View>
  );
}

export function Comunicados(c: any) {
  const t = useT();
  const mid = c.ministry.id;
  const led: Network[] = c.networks.filter((n: Network) => (n.leaderUids || []).includes(c.user.uid));
  const nets: Network[] = c.isAdmin ? c.networks : led;
  const canPost = c.isAdmin || led.length > 0;
  const [aud, setAud] = useState<'all' | 'network' | 'leaders'>(c.isAdmin ? 'all' : 'network');
  const [netId, setNetId] = useState(nets[0] ? nets[0].id : '');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [pin, setPin] = useState(false);
  const [busy, setBusy] = useState(false);

  const post = async () => {
    if (!text.trim()) { toast('Escreva o comunicado.'); return; }
    if (aud === 'network' && !netId) { toast('Escolha a área.'); return; }
    setBusy(true);
    try {
      const data: any = { text: text.trim().slice(0, 2000), audience: aud, authorUid: c.user.uid, authorName: ((c.me && c.me.name) || c.user.displayName || c.user.email || '').slice(0, 120), createdAt: serverTimestamp() };
      if (title.trim()) data.title = title.trim().slice(0, 120);
      if (aud === 'network') { data.networkId = netId; data.networkName = ((nets.find((n) => n.id === netId) || ({} as any)).name || '').slice(0, 120); }
      if (pin && c.isAdmin) data.pinned = true;
      await addDoc(collection(db, 'ministries', mid, 'announcements'), data);
      setTitle(''); setText(''); setPin(false); toast('Comunicado publicado.');
    } catch (e: any) { toast(e && e.code === 'permission-denied' ? 'Sem permissão para este público.' : 'Não foi possível publicar.'); }
    finally { setBusy(false); }
  };

  const items: any[] = [
    ...(c.ann || []),
    ...(c.notices || []).map((n: any) => ({ id: n.id, legacy: true, text: n.text, audience: 'all', createdAtMs: new Date(n.date).getTime() })),
  ].map((a: any) => ({ ...a, ms: a.legacy ? a.createdAtMs : annTime(a) }))
   .sort((a: any, b: any) => Number(!!b.pinned) - Number(!!a.pinned) || b.ms - a.ms);

  const remove = (a: any) => {
    if (!confirmar('Excluir este comunicado?')) return;
    deleteDoc(doc(db, 'ministries', mid, a.legacy ? 'notices' : 'announcements', a.id)).then(() => toast('Comunicado excluído.')).catch(() => toast('Não foi possível excluir.'));
  };
  const togglePin = (a: any) => updateDoc(doc(db, 'ministries', mid, 'announcements', a.id), { pinned: !a.pinned }).catch(() => toast('Não foi possível fixar.'));

  return (
    <View>
      {canPost && (
        <Card>
          <Text style={{ color: t.ink, fontSize: 17, fontWeight: '800', marginBottom: 8 }}>Novo comunicado</Text>
          <Text style={{ color: t.mut, fontWeight: '600', fontSize: 13, marginBottom: 6 }}>Para quem?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {c.isAdmin && <Chip icon="people-outline" text="Toda a igreja" on={aud === 'all'} onPress={() => setAud('all')} />}
            <Chip icon="git-network-outline" text={c.isAdmin ? 'Uma área' : 'Minha área'} on={aud === 'network'} onPress={() => setAud('network')} />
            {c.isAdmin && <Chip icon="ribbon-outline" text="Só líderes" on={aud === 'leaders'} onPress={() => setAud('leaders')} />}
          </View>
          {aud === 'network' && <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>{nets.map((n) => <Chip key={n.id} text={n.name} on={netId === n.id} onPress={() => setNetId(n.id)} />)}</View>}
          <TextField label="Título (opcional)" value={title} onChangeText={setTitle} autoCapitalize="sentences" />
          <TextField label="Mensagem" value={text} onChangeText={setText} multiline numberOfLines={4} autoCapitalize="sentences" placeholder="Ex.: Ensaio geral na sexta, às 20h" />
          {c.isAdmin && <Chip icon="pin-outline" text="Fixar no topo" on={pin} onPress={() => setPin(!pin)} />}
          <Btn icon="send-outline" title={busy ? 'Publicando...' : 'Publicar'} onPress={post} disabled={busy} />
          <Text style={{ color: t.mut, fontSize: 12, marginTop: 8 }}>O comunicado aparece no app de quem é do público escolhido. Para quem ainda não usa o app, use Compartilhar e envie pelo WhatsApp.</Text>
        </Card>
      )}
      {items.length === 0 ? <Empty icon="megaphone-outline" text="Nenhum comunicado por enquanto." /> : items.map((a: any) => {
        const mine = a.authorUid === c.user.uid;
        return (
          <Card key={(a.legacy ? 'l' : 'a') + a.id} style={a.pinned ? { borderColor: t.ac, borderWidth: 2 } : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
              {!!a.pinned && <Icon name="pin" size={14} color={t.ac} style={{ marginRight: 4 }} />}
              <Pill text={audLabel(a)} />
              <Text style={{ color: t.mut, fontSize: 12, marginLeft: 8 }}>{new Date(a.ms).toLocaleDateString('pt-BR')}{a.authorName ? ' · ' + a.authorName : ''}</Text>
            </View>
            {!!a.title && <Text style={{ color: t.ink, fontWeight: '800', fontSize: 16 }}>{a.title}</Text>}
            <Text style={{ color: t.ink, marginTop: 2 }}>{a.text}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              <Btn small kind="ghost" icon="share-social-outline" title="Compartilhar" onPress={() => shareNative((a.title ? a.title + '\n\n' : '') + a.text + '\n\n' + c.ministry.name, a.title || 'Comunicado')} />
              {c.isAdmin && !a.legacy && <Btn small kind="ghost" icon={a.pinned ? 'pin-outline' : 'pin'} title={a.pinned ? 'Desafixar' : 'Fixar'} onPress={() => togglePin(a)} />}
              {(c.isAdmin || (!a.legacy && mine)) && <Btn small kind="danger" icon="trash-outline" title="Excluir" onPress={() => remove(a)} />}
            </View>
          </Card>
        );
      })}
    </View>
  );
}