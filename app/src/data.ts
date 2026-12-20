import { User } from 'firebase/auth';
import { addDoc, arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';

export type Ministry = { id: string; name: string; ownerId: string; memberUids: string[]; leaderUids?: string[]; inviteCode?: string };
export type Network = { id: string; name: string; leaderUids?: string[]; inviteCode?: string };
export type Member = { id: string; name: string; role?: string; funcoes?: string[]; networkIds?: string[]; email?: string; phone?: string; bday?: string; uid?: string; access?: string };
export type Schedule = { id: string; title: string; date: string; start: string; end: string; memberIds: string[]; conf: Record<string, boolean>; networkId?: string; networkName?: string };
export type Notice = { id: string; text: string; date: string };
export type Msg = { id: string; uid: string; name: string; text: string };
export type Unav = { id: string; memberId: string; date: string; reason?: string; createdBy: string; start?: string; end?: string; groupId?: string };

export const CATALOG: { group: string; icon: string; items: string[] }[] = [
  { group: 'Ministério pastoral', icon: 'ribbon-outline', items: ['Apóstolo', 'Bispo', 'Pastor presidente', 'Pastor', 'Pastora', 'Co-pastor', 'Evangelista', 'Missionário(a)', 'Presbítero', 'Diácono', 'Diaconisa', 'Cooperador(a)', 'Auxiliar'] },
  { group: 'Liderança de áreas e grupos', icon: 'people-outline', items: ['Líder de jovens', 'Líder de adolescentes', 'Líder de casais', 'Líder de homens', 'Líder de mulheres', 'Líder de crianças (Kids)', 'Líder de terceira idade', 'Líder de célula', 'Supervisor de rede', 'Discipulador(a)'] },
  { group: 'Louvor e música', icon: 'musical-notes-outline', items: ['Ministro de louvor', 'Vocalista', 'Violão', 'Guitarra', 'Baixo', 'Bateria', 'Teclado', 'Percussão', 'Sopro', 'Regente de coral'] },
  { group: 'Técnica e mídia', icon: 'desktop-outline', items: ['Mesa de som', 'Projeção', 'Transmissão ao vivo', 'Fotografia', 'Filmagem', 'Design e redes sociais', 'Iluminação'] },
  { group: 'Recepção e acolhimento', icon: 'heart-outline', items: ['Recepção', 'Porteiro', 'Estacionamento', 'Segurança', 'Acolhimento de visitantes', 'Intercessão', 'Aconselhamento', 'Cantina'] },
  { group: 'Ensino e ministério infantil', icon: 'book-outline', items: ['Professor(a) de EBD', 'Ministério infantil', 'Berçário', 'Escola de líderes', 'Pregador(a)', 'Ministração da Palavra'] },
  { group: 'Serviço e apoio', icon: 'construct-outline', items: ['Limpeza', 'Cozinha', 'Decoração', 'Manutenção', 'Transporte', 'Tesouraria', 'Secretaria', 'Ação social', 'Missões', 'Eventos', 'Visitação', 'Batismo', 'Santa Ceia', 'Ofertório'] },
];
export const SUGGESTED_NETWORKS = ['Culto de Celebração', 'Culto Conectados', 'Jovens', 'Homens', 'Mulheres', 'Casais', 'Kids (Crianças)', 'Adolescentes', 'Louvor', 'Mídia e Som', 'Recepção', 'Intercessão', 'Limpeza', 'Cozinha'];

export function useList<T>(build: (() => any) | null, deps: any[]): T[] {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    if (!build) { setRows([]); return; }
    return onSnapshot(build(), (s: any) => setRows(s.docs.map((d: any) => ({ id: d.id, ...d.data() }))), (e: any) => console.warn('Firestore:', e.code));
  }, deps);
  return rows;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const emailOf = (u: User) => (u.email || '').trim().toLowerCase();
export const leadersOf = (m: Ministry) => m.leaderUids || [m.ownerId];
// Contas antigas guardavam o uid como id do documento (e tinham o campo "access").
export const muid = (m: Member) => m.uid || (m.access ? m.id : '');
export const funcs = (m: Member) => (m.funcoes && m.funcoes.length ? m.funcoes : m.role && m.role !== 'Membro' ? [m.role] : []);
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const daysUntil = (date: string) => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(date + 'T00:00:00').getTime() - t.getTime()) / 864e5); };
export const fmtDate = (d: string, long = false) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
export const bySched = (a: Schedule, b: Schedule) => (a.date + a.start).localeCompare(b.date + b.start);
export const overlap = (a: { start: string; end: string }, b: { start: string; end: string }) => a.start < b.end && b.start < a.end;
export const endOf = (start: string, end?: string) => {
  if (end && end > start) return end;
  const h = parseInt(start.slice(0, 2), 10) + 2;
  return h >= 24 ? '23:59' : `${pad(h)}:${start.slice(3, 5)}`;
};

/* ---------- Choques de escala (regras por tipo de area) ---------- */
export type ClashItem = { label: string; date: string; start: string; end: string; scheduleId?: string; networkId?: string };
export type Clash = { key: string; memberId: string; name: string; date: string; a: ClashItem; b: ClashItem };
export type Occ = 'exclusive' | 'band' | 'pontual' | 'flex';
export type Cand = { networkId?: string; kind?: string; bandIds?: string[] };
export type RuleCtx = { networks: Network[]; maxMonth: number; exceptions: { memberId: string; a: string; b: string }[] };

let CTX: RuleCtx = { networks: [], maxMonth: 0, exceptions: [] };
export const setRuleCtx = (c: RuleCtx) => { CTX = c; };

const nrm = (s?: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const isBandLabel = (l?: string) => /louvor|banda|danca|teatro|adora/.test(nrm(l));
const mins = (t: string) => parseInt((t || '00:00').slice(0, 2), 10) * 60 + parseInt((t || '00:00').slice(3, 5), 10);
type Occupation = { occ: Occ; prep: number; netId: string };

function occOf(s: any, memberId: string): Occupation {
  const netId = s.networkId || '';
  if (s.kind === 'culto' && Array.isArray(s.slots)) {
    const band = s.slots.some((x: any) => (x.memberIds || []).includes(memberId) && isBandLabel(x.label));
    const lp = CTX.networks.find((n) => nrm(n.name).includes('louvor'));
    return band ? { occ: 'band', prep: lp?.prep || 0, netId } : { occ: 'pontual', prep: 0, netId };
  }
  const n = CTX.networks.find((x) => x.id === netId);
  return { occ: ((n?.occ as Occ) || 'exclusive'), prep: n?.prep || 0, netId };
}
const winOf = (s: { start: string; end: string }, prep: number) => ({ a: Math.max(0, mins(s.start) - prep), b: mins(s.end) });
const ovl = (x: { a: number; b: number }, y: { a: number; b: number }) => x.a < y.b && y.a < x.b;

function levelOf(x: Occupation, y: Occupation, memberId: string): 'block' | 'warn' | 'ok' {
  if (CTX.exceptions.some((e) => e.memberId === memberId && ((e.a === x.netId && e.b === y.netId) || (e.a === y.netId && e.b === x.netId)))) return 'ok';
  if (x.occ === 'flex' || y.occ === 'flex') return 'ok';
  if (x.occ === 'exclusive' || y.occ === 'exclusive') return 'block';
  if (x.occ === 'band' && y.occ === 'band') return 'warn';
  return 'ok';
}

const schedItem = (s: Schedule): ClashItem => ({ label: `${s.title} · ${s.networkName || 'Sem área'}`, date: s.date, start: s.start, end: s.end, scheduleId: s.id, networkId: s.networkId });
const unavItem = (u: Unav): ClashItem => ({ label: `Indisponível${u.reason ? ' – ' + u.reason : ''}`, date: u.date, start: u.start || '00:00', end: u.end || '23:59' });

export function allClashes(schedules: Schedule[], unavs: Unav[], members: Member[], from: string): Clash[] {
  const out: Clash[] = [];
  members.forEach((m) => {
    const sc = schedules.filter((s) => s.date >= from && (s.memberIds || []).includes(m.id)).map((s) => ({ it: schedItem(s), oc: occOf(s, m.id), sched: true }));
    const un = unavs.filter((u) => u.date >= from && u.memberId === m.id).map((u) => ({ it: unavItem(u), oc: { occ: 'exclusive' as Occ, prep: 0, netId: '' }, sched: false }));
    const items = [...sc, ...un];
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        if (a.it.date !== b.it.date || (!a.sched && !b.sched)) continue;
        if (!ovl(winOf(a.it, a.oc.prep), winOf(b.it, b.oc.prep))) continue;
        const lv = !a.sched || !b.sched ? 'block' : levelOf(a.oc, b.oc, m.id);
        if (lv === 'block') out.push({ key: `${m.id}_${i}_${j}`, memberId: m.id, name: m.name, date: a.it.date, a: a.it, b: b.it });
      }
    }
  });
  return out.sort((x, y) => x.date.localeCompare(y.date));
}

function candOcc(cand: Cand | undefined, memberId: string): Occupation {
  const s: any = { networkId: cand?.networkId || '', kind: cand?.kind, slots: cand?.kind === 'culto' ? [{ label: 'Louvor', memberIds: cand?.bandIds || [] }] : undefined };
  return occOf(s, memberId);
}

function scan(schedules: Schedule[], unavs: Unav[], members: Member[], sel: string[], date: string, start: string, end: string, ignoreId?: string, cand?: Cand) {
  const out: { memberId: string; name: string; block: ClashItem[]; warn: string[] }[] = [];
  sel.forEach((id) => {
    const m = members.find((x) => x.id === id);
    if (!m) return;
    const mine = candOcc(cand, id);
    const w = winOf({ start, end }, mine.prep);
    const block: ClashItem[] = [];
    const warn: string[] = [];
    schedules.filter((s) => s.id !== ignoreId && s.date === date && (s.memberIds || []).includes(id)).forEach((s) => {
      const o = occOf(s, id);
      if (!ovl(w, winOf(s, o.prep))) return;
      const lv = levelOf(mine, o, id);
      if (lv === 'block') block.push(schedItem(s));
      else if (lv === 'warn') warn.push(`${s.title} · ${s.networkName || 'Sem área'} (${s.start}–${s.end}): duas funções de palco ao mesmo tempo`);
    });
    unavs.filter((u) => u.memberId === id && u.date === date).forEach((u) => { const it = unavItem(u); if (ovl(w, winOf(it, 0))) block.push(it); });
    if (CTX.maxMonth > 0) {
      const ym = date.slice(0, 7);
      const n = schedules.filter((s) => s.id !== ignoreId && s.date.slice(0, 7) === ym && (s.memberIds || []).includes(id)).length;
      if (n + 1 > CTX.maxMonth) warn.push(`já tem ${n} escala(s) neste mês (limite sugerido: ${CTX.maxMonth})`);
    }
    out.push({ memberId: id, name: m.name, block, warn });
  });
  return out;
}

export function candidateClashes(schedules: Schedule[], unavs: Unav[], members: Member[], sel: string[], date: string, start: string, end: string, ignoreId?: string, cand?: Cand) {
  return scan(schedules, unavs, members, sel, date, start, end, ignoreId, cand).filter((x) => x.block.length).map((x) => ({ memberId: x.memberId, name: x.name, items: x.block }));
}
export function candidateWarnings(schedules: Schedule[], unavs: Unav[], members: Member[], sel: string[], date: string, start: string, end: string, ignoreId?: string, cand?: Cand) {
  return scan(schedules, unavs, members, sel, date, start, end, ignoreId, cand).filter((x) => x.warn.length).map((x) => ({ memberId: x.memberId, name: x.name, notes: x.warn }));
}
/* ---------- Ministério (igreja) ---------- */
export async function createMinistry(user: User, name: string) {
  const ref = doc(collection(db, 'ministries'));
  const mem = doc(collection(db, 'ministries', ref.id, 'members'));
  const b = writeBatch(db);
  b.set(ref, { name, ownerId: user.uid, memberUids: [user.uid], leaderUids: [user.uid], createdAt: serverTimestamp() });
  b.set(mem, { name: user.displayName || user.email || 'Administrador', role: 'Membro', funcoes: [], networkIds: [], email: emailOf(user), phone: '', bday: '', uid: user.uid, createdAt: serverTimestamp() });
  await b.commit();
  return ref.id;
}

export async function joinRegistered(user: User, known: string[] = [], force = false): Promise<string[]> {
  const email = emailOf(user);
  if (!email || !user.emailVerified) return [];
  const snap = await getDocs(query(collection(db, 'allowedEmails'), where('email', '==', email)));
  const joined: string[] = [];
  for (const d of snap.docs) {
    const a: any = d.data();
    const mid = a.ministryId as string;
    if (!mid || known.includes(mid)) continue;
    if (!force) { try { if (localStorage.getItem('cresgate-left-' + mid) === '1') continue; } catch {} }
    try { localStorage.removeItem('cresgate-left-' + mid); } catch {}
    try {
      await updateDoc(doc(db, 'ministries', mid), { memberUids: arrayUnion(user.uid) });
      if (a.memberId) await updateDoc(doc(db, 'ministries', mid, 'members', a.memberId), { uid: user.uid }).catch(() => {});
      joined.push(mid);
    } catch {}
  }
  return joined;
}

export async function joinMinistry(user: User, _code: string) {
  if (!user.emailVerified) throw new Error('Confirme o seu e-mail primeiro (enviamos um link para a sua caixa de entrada) e tente de novo.');
  const ids = await joinRegistered(user, [], true);
  if (!ids.length) throw new Error('Não encontramos o cadastro deste e-mail. Se você já participa, ele já está na sua lista; senão, peça à liderança para cadastrar o seu e-mail.');
  return ids[0];
}

export async function leaveMinistry(min: Ministry, uid: string) {
  try { localStorage.setItem('cresgate-left-' + min.id, '1'); } catch {}
  const isAdm = leadersOf(min).includes(uid);
  await updateDoc(doc(db, 'ministries', min.id), isAdm
    ? { memberUids: arrayRemove(uid), leaderUids: leadersOf(min).filter((x) => x !== uid) }
    : { memberUids: arrayRemove(uid) });
}

export async function setAdmin(min: Ministry, uid: string, on: boolean) {
  const cur = leadersOf(min);
  await updateDoc(doc(db, 'ministries', min.id), { leaderUids: on ? Array.from(new Set([...cur, uid])) : cur.filter((x) => x !== uid) });
}

/* ---------- Membros ---------- */
export async function saveMember(mid: string, data: Partial<Member>, id?: string) {
  const out: any = {};
  if (data.name !== undefined) out.name = data.name.trim();
  if (data.funcoes !== undefined) { out.funcoes = data.funcoes; out.role = data.funcoes[0] || 'Membro'; }
  if (data.networkIds !== undefined) out.networkIds = data.networkIds;
  if (data.email !== undefined) out.email = data.email.trim().toLowerCase();
  if (data.phone !== undefined) out.phone = data.phone.trim();
  if (data.bday !== undefined) out.bday = data.bday;
  if (id) await updateDoc(doc(db, 'ministries', mid, 'members', id), out);
  else await addDoc(collection(db, 'ministries', mid, 'members'), { role: 'Membro', funcoes: [], networkIds: [], email: '', phone: '', bday: '', ...out, createdAt: serverTimestamp() });
}

export async function removeMember(min: Ministry, m: Member) {
  const b = writeBatch(db);
  const sc = await getDocs(query(collection(db, 'ministries', min.id, 'schedules'), where('memberIds', 'array-contains', m.id)));
  sc.forEach((d) => b.update(d.ref, { memberIds: arrayRemove(m.id) }));
  const un = await getDocs(query(collection(db, 'ministries', min.id, 'unavailability'), where('memberId', '==', m.id)));
  un.forEach((d) => b.delete(d.ref));
  b.delete(doc(db, 'ministries', min.id, 'members', m.id));
  const uid = muid(m);
  if (uid) b.update(doc(db, 'ministries', min.id), { memberUids: arrayRemove(uid), leaderUids: leadersOf(min).filter((x) => x !== uid) });
  await b.commit();
}

/* ---------- Redes ---------- */
export async function saveNetwork(mid: string, data: { name: string; leaderUids: string[] }, id?: string) {
  const body = { name: data.name.trim(), leaderUids: data.leaderUids };
  if (id) await updateDoc(doc(db, 'ministries', mid, 'networks', id), body);
  else await addDoc(collection(db, 'ministries', mid, 'networks'), { ...body, createdAt: serverTimestamp() });
}

export async function deleteNetwork(mid: string, id: string) {
  const b = writeBatch(db);
  b.delete(doc(db, 'ministries', mid, 'networks', id));
  const ms = await getDocs(query(collection(db, 'ministries', mid, 'members'), where('networkIds', 'array-contains', id)));
  ms.forEach((d) => b.update(d.ref, { networkIds: arrayRemove(id) }));
  await b.commit();
}

export async function createSuggestedNetworks(mid: string, names: string[]) {
  const b = writeBatch(db);
  names.forEach((name) => b.set(doc(collection(db, 'ministries', mid, 'networks')), { name, leaderUids: [], createdAt: serverTimestamp() }));
  await b.commit();
}

/* ---------- Escalas e indisponibilidades ---------- */
export async function saveSchedule(min: Ministry, s: { title: string; date: string; start: string; end: string; memberIds: string[]; networkId: string; networkName: string }, by: string, existing?: Schedule) {
  if (existing) await updateDoc(doc(db, 'ministries', min.id, 'schedules', existing.id), { ...s, updatedAt: serverTimestamp() });
  else await addDoc(collection(db, 'ministries', min.id, 'schedules'), { ...s, conf: {}, createdBy: by, createdAt: serverTimestamp() });
}

export async function addUnav(mid: string, memberId: string, date: string, reason: string, by: string) {
  await addDoc(collection(db, 'ministries', mid, 'unavailability'), { memberId, date, reason, createdBy: by, createdAt: serverTimestamp() });
}