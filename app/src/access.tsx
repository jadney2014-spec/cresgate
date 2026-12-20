import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { sendEmailVerification } from 'firebase/auth';
import { collection, doc, onSnapshot, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import { Btn, Card, Icon, useT } from './ui';
import { Ministry, joinRegistered } from './data';
import { toast } from './extra';

const EMAIL = /^\S+@\S+\.\S+$/;

// Administrador: mantem a lista de e-mails autorizados igual ao cadastro de pessoas.
export function useAllowedSync(mid: string | null, isAdmin: boolean) {
  useEffect(() => {
    if (!mid || !isAdmin) return;
    let m: any[] | null = null; let r: any[] | null = null; let timer: any;
    const run = () => {
      if (!m || !r) return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (!m || !r || m.length === 0) return;
        const want = new Map<string, string>();
        m.forEach((x) => { const e = String(x.email || '').trim().toLowerCase(); if (EMAIL.test(e)) want.set(e, x.id); });
        const have = new Map<string, any>(r.map((x) => [x.email, x] as [string, any]));
        const ops: ((b: any) => void)[] = [];
        want.forEach((memberId, email) => {
          const cur = have.get(email);
          if (!cur || cur.memberId !== memberId) ops.push((b) => b.set(doc(db, 'allowedEmails', mid + '__' + email), { ministryId: mid, email, memberId, createdAt: serverTimestamp() }));
        });
        r.forEach((x) => { if (!want.has(x.email)) ops.push((b) => b.delete(doc(db, 'allowedEmails', x.id))); });
        for (let i = 0; i < ops.length; i += 400) {
          const b = writeBatch(db);
          ops.slice(i, i + 400).forEach((f) => f(b));
          await b.commit().catch(() => {});
        }
      }, 1500);
    };
    const u1 = onSnapshot(collection(db, 'ministries', mid, 'members'), (s) => { m = s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })); run(); }, () => {});
    const u2 = onSnapshot(query(collection(db, 'allowedEmails'), where('ministryId', '==', mid)), (s) => { r = s.docs.map((d) => ({ id: d.id, ...(d.data() as any) })); run(); }, () => {});
    return () => { clearTimeout(timer); u1(); u2(); };
  }, [mid, isAdmin]);
}

// Quem ainda nao esta em nenhuma igreja: confere o e-mail e entra automaticamente se estiver cadastrado.
export function useAutoJoin(user: any, ministries: Ministry[], onJoined: (id: string) => void) {
  const [status, setStatus] = useState<'idle' | 'checking' | 'unverified' | 'none' | 'error'>('idle');
  const ref = useRef(ministries);
  ref.current = ministries;
  const cb = useRef(onJoined);
  cb.current = onJoined;

  const run = async () => {
    if (ref.current.length > 0) { setStatus('idle'); return; }
    setStatus('checking');
    try {
      try { await auth.currentUser?.reload(); await auth.currentUser?.getIdToken(true); } catch {}
      const u: any = auth.currentUser;
      if (!u || !u.emailVerified) { setStatus('unverified'); return; }
      const ids = await joinRegistered(u, ref.current.map((x) => x.id));
      if (ids.length) { toast('Você entrou na sua igreja! 🙏'); cb.current(ids[0]); setStatus('idle'); }
      else setStatus('none');
    } catch { setStatus('error'); }
  };
  const resend = async () => {
    try { if (auth.currentUser) { await sendEmailVerification(auth.currentUser); toast('E-mail reenviado. Veja também a caixa de spam.'); } }
    catch { toast('Não foi possível reenviar agora. Tente em alguns minutos.'); }
  };

  useEffect(() => { const t = setTimeout(run, 2500); return () => clearTimeout(t); }, [user.uid]);
  useEffect(() => { if (ministries.length > 0 && status !== 'idle') setStatus('idle'); }, [ministries.length]);
  return { status, run, resend };
}

export function AccessCard({ acc, user }: any) {
  const t = useT();
  if (!acc || acc.status === 'idle') return null;
  const email = user.email || 'o seu e-mail';
  const cfg: any = {
    checking: { icon: 'hourglass-outline', title: 'Verificando o seu acesso...', text: '', btn: null },
    unverified: { icon: 'mail-unread-outline', title: 'Confirme o seu e-mail', text: `Enviamos um link de confirmação para ${email}. Abra o e-mail (veja também o spam), toque no link e volte aqui.`, btn: 'Já confirmei' },
    none: { icon: 'person-circle-outline', title: 'Seu e-mail ainda não está cadastrado em nenhuma igreja', text: `Para entrar, a liderança precisa ter cadastrado ${email}. Peça o cadastro (ou preencha o formulário do link de cadastro) e use o mesmo e-mail aqui.`, btn: 'Verificar de novo' },
    error: { icon: 'cloud-offline-outline', title: 'Não foi possível verificar o seu acesso', text: 'Confira a conexão e tente de novo.', btn: 'Tentar de novo' },
  }[acc.status];
  if (!cfg) return null;
  return (
    <View style={{ padding: 16, paddingBottom: 0 }}>
      <Card style={{ borderColor: t.ac, borderWidth: 2, marginBottom: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name={cfg.icon} size={26} color={t.ac} style={{ marginRight: 10 }} />
          <Text style={{ color: t.ink, fontWeight: '800', fontSize: 16, flex: 1 }}>{cfg.title}</Text>
        </View>
        {!!cfg.text && <Text style={{ color: t.mut, marginTop: 6 }}>{cfg.text}</Text>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {!!cfg.btn && <Btn small title={cfg.btn} onPress={acc.run} />}
          {acc.status === 'unverified' && <Btn small kind="ghost" title="Reenviar e-mail" onPress={acc.resend} />}
        </View>
      </Card>
    </View>
  );
}