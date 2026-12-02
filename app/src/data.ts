import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { arrayRemove, arrayUnion, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

export type Ministry = { id: string; name: string; ownerId: string; memberUids: string[] };
export type Member = { id: string; name: string; role: string; access: 'leader' | 'member'; bday?: string };
export type Schedule = { id: string; title: string; date: string; start: string; end: string; memberIds: string[]; conf: Record<string, boolean> };
export type Notice = { id: string; text: string; date: string };
export type Msg = { id: string; uid: string; name: string; text: string };
export type Busy = { id: string; uid: string; date: string; start: string; end: string; kind: 'schedule' | 'unavail'; ministryId?: string; ministryName?: string; title?: string; reason?: string };

export function useList<T>(build: (() => any) | null, deps: any[]): T[] {
  const [rows, setRows] = useState<T[]>([]);
  useEffect(() => {
    if (!build) { setRows([]); return; }
    return onSnapshot(build(), (s: any) => setRows(s.docs.map((d: any) => ({ id: d.id, ...d.data() }))), (e: any) => console.warn('Firestore:', e.code));
  }, deps);
  return rows;
}

const pad = (n: number) => String(n).padStart(2, '0');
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

export async function createMinistry(user: User, name: string) {
  const ref = doc(collection(db, 'ministries'));
  const b = writeBatch(db);
  b.set(ref, { name, ownerId: user.uid, memberUids: [user.uid], createdAt: serverTimestamp() });
  b.set(doc(db, 'ministries', ref.id, 'members', user.uid), { name: user.displayName || user.email || 'Líder', role: 'Líder', access: 'leader', bday: '' });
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
  const b = writeBatch(db);
  b.update(ref, { memberUids: arrayUnion(user.uid) });
  b.set(doc(db, 'ministries', id, 'members', user.uid), { name: user.displayName || user.email || 'Membro', role: 'Membro', access: 'member', bday: '' });
  await b.commit();
  return id;
}

export async function removeMember(mid: string, uid: string) {
  const b = writeBatch(db);
  b.delete(doc(db, 'ministries', mid, 'members', uid));
  b.update(doc(db, 'ministries', mid), { memberUids: arrayRemove(uid) });
  await b.commit();
}

export async function findConflicts(uids: string[], date: string, start: string, end: string, members: Member[]) {
  const out: string[] = [];
  for (const uid of uids) {
    const snap = await getDocs(query(collection(db, 'busy'), where('uid', '==', uid), where('date', '==', date)));
    snap.forEach((d: any) => {
      const b = d.data() as Busy;
      if (overlap({ start, end }, { start: b.start, end: b.end })) {
        out.push(`${members.find((m) => m.id === uid)?.name || 'Pessoa'}: ${labelBusy(b)} (${b.start}–${b.end})`);
      }
    });
  }
  return out;
}

export async function createSchedule(m: Ministry, s: { title: string; date: string; start: string; end: string; memberIds: string[] }, by: string) {
  const ref = doc(collection(db, 'ministries', m.id, 'schedules'));
  const b = writeBatch(db);
  b.set(ref, { ...s, conf: {}, createdBy: by, createdAt: serverTimestamp() });
  s.memberIds.forEach((uid) =>
    b.set(doc(db, 'busy', `${ref.id}_${uid}`), { kind: 'schedule', uid, date: s.date, start: s.start, end: s.end, ministryId: m.id, ministryName: m.name, title: s.title, scheduleId: ref.id }));
  await b.commit();
}

export async function deleteSchedule(mid: string, s: Schedule) {
  const b = writeBatch(db);
  b.delete(doc(db, 'ministries', mid, 'schedules', s.id));
  (s.memberIds || []).forEach((uid) => b.delete(doc(db, 'busy', `${s.id}_${uid}`)));
  await b.commit();
}