import { User } from 'firebase/auth';
import { addDoc, arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';

export type Ministry = { id: string; name: string; ownerId: string; memberUids: string[]; leaderUids?: string[] };
export type Member = { id: string; name: string; role: string; email?: string; phone?: string; bday?: string; uid?: string };
export type Schedule = { id: string; title: string; date: string; start: string; end: string; memberIds: string[]; conf: Record<string, boolean> };
export type Notice = { id: string; text: string; date: string };
export type Msg = { id: string; uid: string; name: string; text: string };
export type Busy = { id: string; kind: 'schedule' | 'unavail'; pid: string; date: string; start: string; end: string; ministryId?: string; ministryName?: string; title?: string; reason?: string; scheduleId?: string };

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
export const labelBusy = (b: Busy) => (b.kind === 'unavail' ? `Indisponível${b.reason ? ' – ' + b.reason : ''}` : `${b.title || 'Escala'} · ${b.ministryName || ''}`);

// Identidade da pessoa para detectar choques entre ministérios: o e-mail.
export const pidOf = (mid: string, m: Member) => (m.email || '').trim().toLowerCase() || (m.uid ? `u_${m.uid}` : `m_${mid}_${m.id}`);
export const myPids = (u: User) => [emailOf(u), `u_${u.uid}`];

export async function createMinistry(user: User, name: string) {
  const ref = doc(collection(db, 'ministries'));
  const mem = doc(collection(db, 'ministries', ref.id, 'members'));
  const b = writeBatch(db);
  b.set(ref, { name, ownerId: user.uid, memberUids: [user.uid], leaderUids: [user.uid], createdAt: serverTimestamp() });
  b.set(mem, { name: user.displayName || user.email || 'Líder', role: 'Líder', email: emailOf(user), phone: '', bday: '', uid: user.uid, createdAt: serverTimestamp() });
  await b.commit();
  return ref.id;
}

export async function joinMinistry(user: User, code: string) {
  const id = code.trim();
  if (!id) throw new Error('Digite o código do ministério.');
  const ref = doc(db, 'ministries', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Código não encontrado.');
  if ((snap.data().memberUids || []).includes(user.uid)) throw new Error('Você já participa deste ministério.');
  await updateDoc(ref, { memberUids: arrayUnion(user.uid) });
  const col = collection(db, 'ministries', id, 'members');
  const found = await getDocs(query(col, where('email', '==', emailOf(user))));
  const free = found.docs.find((d) => !d.data().uid);
  if (free) await updateDoc(free.ref, { uid: user.uid });
  else await addDoc(col, { name: user.displayName || user.email || 'Membro', role: 'Membro', email: emailOf(user), phone: '', bday: '', uid: user.uid, createdAt: serverTimestamp() });
  return id;
}

export async function saveMember(mid: string, data: Partial<Member>, id?: string) {
  const clean = { name: (data.name || '').trim(), role: (data.role || '').trim() || 'Membro', email: (data.email || '').trim().toLowerCase(), phone: (data.phone || '').trim(), bday: data.bday || '' };
  if (id) await updateDoc(doc(db, 'ministries', mid, 'members', id), clean);
  else await addDoc(collection(db, 'ministries', mid, 'members'), { ...clean, createdAt: serverTimestamp() });
}

export async function removeMember(mid: string, m: Member) {
  const b = writeBatch(db);
  const sc = await getDocs(query(collection(db, 'ministries', mid, 'schedules'), where('memberIds', 'array-contains', m.id)));
  sc.forEach((d) => { b.update(d.ref, { memberIds: arrayRemove(m.id) }); b.delete(doc(db, 'busy', `${d.id}_${m.id}`)); });
  b.delete(doc(db, 'ministries', mid, 'members', m.id));
  if (m.uid) b.update(doc(db, 'ministries', mid), { memberUids: arrayRemove(m.uid), leaderUids: arrayRemove(m.uid) });
  await b.commit();
}

export async function setLeader(min: Ministry, uid: string) {
  await updateDoc(doc(db, 'ministries', min.id), { leaderUids: Array.from(new Set([...leadersOf(min), uid])) });
}

export async function findConflicts(people: { name: string; pid: string }[], date: string, start: string, end: string, ignoreSid?: string) {
  const out: string[] = [];
  for (const p of people) {
    const snap = await getDocs(query(collection(db, 'busy'), where('pid', '==', p.pid), where('date', '==', date)));
    snap.forEach((d: any) => {
      const b = d.data() as Busy;
      if (ignoreSid && b.scheduleId === ignoreSid) return;
      if (overlap({ start, end }, b)) out.push(`${p.name}: ${labelBusy(b)} (${b.start}–${b.end})`);
    });
  }
  return out;
}

export async function saveSchedule(min: Ministry, members: Member[], s: { title: string; date: string; start: string; end: string; memberIds: string[] }, by: string, existing?: Schedule) {
  const ref = existing ? doc(db, 'ministries', min.id, 'schedules', existing.id) : doc(collection(db, 'ministries', min.id, 'schedules'));
  const b = writeBatch(db);
  if (existing) b.update(ref, { ...s, updatedAt: serverTimestamp() });
  else b.set(ref, { ...s, conf: {}, createdBy: by, createdAt: serverTimestamp() });
  (existing?.memberIds || []).filter((id) => !s.memberIds.includes(id)).forEach((id) => b.delete(doc(db, 'busy', `${ref.id}_${id}`)));
  s.memberIds.forEach((id) => {
    const m = members.find((x) => x.id === id);
    if (!m) return;
    b.set(doc(db, 'busy', `${ref.id}_${id}`), { kind: 'schedule', pid: pidOf(min.id, m), memberName: m.name, date: s.date, start: s.start, end: s.end, ministryId: min.id, ministryName: min.name, title: s.title, scheduleId: ref.id });
  });
  await b.commit();
}

export async function deleteSchedule(mid: string, s: Schedule) {
  const b = writeBatch(db);
  b.delete(doc(db, 'ministries', mid, 'schedules', s.id));
  (s.memberIds || []).forEach((id) => b.delete(doc(db, 'busy', `${s.id}_${id}`)));
  await b.commit();
}