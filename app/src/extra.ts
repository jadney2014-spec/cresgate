import { Linking, Platform } from 'react-native';
import { Member, Schedule, fmtDate, funcs, muid, todayStr } from './data';

export type Notif = { key: string; kind: 'new' | 'state'; icon: string; title: string; text: string; route?: string; urgent?: boolean; at?: number };

export const first = (s?: string) => (s || '').split(' ')[0];
const hue = (s: string) => { let h = 0; for (const ch of s || 'x') h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
export const netColor = (name?: string) => netTheme(name).color;
export const confirmar = (msg: string) => (Platform.OS === 'web' ? window.confirm(msg) : true);
export const openUrl = (u: string) => Linking.openURL(u).catch(() => {});

export function alarm() {
  if (Platform.OS !== 'web') return;
  try {
    (navigator as any).vibrate && (navigator as any).vibrate([200, 100, 200]);
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const a = new AC();
    [0, 0.25].forEach((d) => {
      const o = a.createOscillator(); const g = a.createGain();
      o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.12;
      o.connect(g); g.connect(a.destination);
      o.start(a.currentTime + d); o.stop(a.currentTime + d + 0.18);
    });
  } catch {}
}

export function addDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Situação de uma pessoa numa escala: resposta pelo link (rsvp) ou confirmação feita logada (conf).
export function statusOf(s: Schedule, m: Member, rsvps: any[]): 'yes' | 'no' | 'pending' {
  const r = (rsvps || []).find((x) => x.scheduleId === s.id && x.memberId === m.id);
  if (r && (r.status === 'yes' || r.status === 'no')) return r.status;
  const u = muid(m);
  if (u && (s as any).conf?.[u]) return 'yes';
  return 'pending';
}

const PUBLIC_SITE = (process.env.EXPO_PUBLIC_SITE_URL || 'https://cresgate-4f582.web.app').replace(/\/$/, '');
export const siteOrigin = () => {
  if (Platform.OS !== 'web') return PUBLIC_SITE;
  const h = window.location.hostname;
  const local = h === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.endsWith('.local');
  return local ? PUBLIC_SITE : window.location.origin;
};
const origin = () => siteOrigin();
export const scheduleLink = (mid: string, token: string) => `${origin()}/?m=${mid}&c=${token}`;

export function waLink(phone: string | undefined, text: string) {
  let d = (phone || '').replace(/\D/g, '');
  if (d && d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

export function shareText(s: any, c: any) {
  const team = (s.memberIds || []).map((id: string) => c.members.find((m: Member) => m.id === id)).filter(Boolean);
  return `*${s.title}*${s.networkName ? ' (' + s.networkName + ')' : ''}\n${fmtDate(s.date, true)} · ${s.start}–${s.end}\n\n*Equipe*\n` +
    team.map((m: Member) => `• ${m.name}${funcs(m).length ? ' – ' + funcs(m).join(', ') : ''}`).join('\n') + `\n\n(${c.ministry.name})`;
}

export function inviteText(name: string, s: any, ministry: string, link: string) {
  return `Olá, ${first(name)}! 🙏\nVocê foi escalado(a) em *${s.title}*${s.networkName ? ' (' + s.networkName + ')' : ''}.\n📅 ${fmtDate(s.date, true)} · ${s.start}\n\nConfirme sua presença por este link (não precisa de login):\n${link}\n\n${ministry} — Deus abençoe!`;
}

export function downloadIcs(items: { id: string; title: string; date: string; start: string; end: string; desc?: string }[], filename: string) {
  if (Platform.OS !== 'web') return;
  const esc = (s: string) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const dt = (d: string, t: string) => d.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cresgate//PT-BR', 'CALSCALE:GREGORIAN'];
  items.forEach((i) => {
    lines.push('BEGIN:VEVENT', `UID:${i.id}@cresgate`, `DTSTAMP:${stamp}`, `DTSTART:${dt(i.date, i.start)}`, `DTEND:${dt(i.date, i.end)}`, `SUMMARY:${esc(i.title)}`, `DESCRIPTION:${esc(i.desc || '')}`);
    [['-P2D', 'Faltam 2 dias'], ['-PT2H', 'Faltam 2 horas']].forEach(([tr, d]) => lines.push('BEGIN:VALARM', `TRIGGER:${tr}`, 'ACTION:DISPLAY', `DESCRIPTION:${d}`, 'END:VALARM'));
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename + '.ics';
  document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- Notificações (calculadas no próprio app) ---------- */
export const readSeen = (uid: string) => {
  try { const v = localStorage.getItem('cresgate-seen-' + uid); return v ? Number(v) : Date.now() - 3 * 864e5; } catch { return Date.now() - 3 * 864e5; }
};
export const writeSeen = (uid: string, ts: number) => { try { localStorage.setItem('cresgate-seen-' + uid, String(ts)); } catch {} };

export function buildNotifs(a: any): Notif[] {
  const out: Notif[] = [];
  const now = Date.now();
  const today = todayStr();
  const me: Member | undefined = a.me;
  const at = (s: any) => new Date(s.date + 'T' + s.start + ':00').getTime();
  if (me) {
    a.schedules.filter((s: any) => s.date >= today && (s.memberIds || []).includes(me.id)).forEach((s: any) => {
      const st = statusOf(s, me, a.rsvps);
      const h = (at(s) - now) / 36e5;
      const created = s.createdAt?.toMillis ? s.createdAt.toMillis() : 0;
      const when = `${s.title} · ${fmtDate(s.date)} ${s.start}`;
      if (created > a.seen && s.createdBy !== a.user.uid) out.push({ key: 'new_' + s.id, kind: 'new', icon: 'calendar', title: 'Você foi escalado(a)', text: when, route: 'escalas', at: created });
      if (st === 'pending') out.push({ key: 'pend_' + s.id, kind: 'state', icon: 'thumbs-up-outline', title: 'Confirme sua presença', text: when, route: 'escalas', urgent: h <= 48 });
      if (st !== 'no' && h > 0 && h <= 48) out.push({ key: 'rem_' + s.id + (h <= 2 ? '_2' : '_48'), kind: 'state', icon: 'alarm-outline', title: h <= 2 ? 'Falta menos de 2 horas' : 'Falta menos de 48 horas', text: when, route: 'escalas', urgent: h <= 2 });
    });
  }
  const lead = (s: any) => a.isAdmin || ((a.networks || []).find((n: any) => n.id === s.networkId)?.leaderUids || []).includes(a.user.uid);
  a.schedules.filter((s: any) => s.date >= today && lead(s)).forEach((s: any) => {
    const rs = a.rsvps.filter((r: any) => r.scheduleId === s.id);
    rs.filter((r: any) => r.status === 'no').forEach((r: any) =>
      out.push({ key: 'no_' + r.id, kind: 'state', icon: 'close-circle-outline', title: `${r.memberName} não pode`, text: `${s.title} · ${fmtDate(s.date)}${r.reason ? ' — ' + r.reason : ''}. Precisa de substituto.`, route: 'escalas', urgent: true }));
    const h = (at(s) - now) / 36e5;
    const pend = rs.filter((r: any) => r.status === 'pending').length;
    if (pend > 0 && h > 0 && h <= 24) out.push({ key: 'nores_' + s.id, kind: 'state', icon: 'help-circle-outline', title: `${pend} pessoa(s) sem resposta`, text: `${s.title} · ${fmtDate(s.date)} ${s.start}`, route: 'escalas', urgent: true });
  });
  (a.clashes || []).slice(0, 10).forEach((k: any) =>
    out.push({ key: 'clash_' + k.key, kind: 'state', icon: 'warning', title: `Choque: ${k.name}`, text: `${fmtDate(k.date)} · ${k.a.label} × ${k.b.label}`, route: 'escalas', urgent: true }));
  a.notices.forEach((n: any) => {
    const ts = new Date(n.date).getTime();
    if (ts > a.seen && now - ts < 7 * 864e5) out.push({ key: 'not_' + n.id, kind: 'new', icon: 'megaphone-outline', title: 'Novo aviso', text: n.text, route: 'avisos', at: ts });
  });
  a.members.filter((m: Member) => m.bday && m.bday === today.slice(5)).forEach((m: Member) =>
    out.push({ key: 'bd_' + m.id + today, kind: 'state', icon: 'gift-outline', title: `Aniversário de ${first(m.name)} 🎂`, text: 'Hoje! Que tal mandar uma mensagem?', route: 'aniversarios' }));
  return out.sort((x, y) => Number(!!y.urgent) - Number(!!x.urgent));
}

const t0 = Date.now();
const shown = new Set<string>();
function showNote(title: string, body: string) {
  try {
    navigator.serviceWorker?.getRegistration().then((r) => (r ? r.showNotification(title, { body, icon: '/icon-192.png' }) : new Notification(title, { body }))).catch(() => {});
  } catch { try { new Notification(title, { body }); } catch {} }
}
export function notifyNew(list: Notif[]) {
  if (Platform.OS !== 'web' || typeof Notification === 'undefined') return;
  const fresh = list.filter((n) => !shown.has(n.key));
  list.forEach((n) => shown.add(n.key));
  if (Date.now() - t0 < 10000 || Notification.permission !== 'granted') return;
  fresh.filter((n) => n.urgent || n.kind === 'new').slice(0, 3).forEach((n) => showNote(n.title, n.text));
}

/* ---------- PWA ---------- */
let deferred: any = null;
export function setupPwa() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const add = (tag: string, attrs: Record<string, string>) => { const e = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); document.head.appendChild(e); };
  if (!document.querySelector('link[rel="manifest"]')) add('link', { rel: 'manifest', href: '/manifest.json' });
  add('meta', { name: 'theme-color', content: '#3B4FD8' });
  try { const vp = document.querySelector('meta[name="viewport"]'); if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1, interactive-widget=resizes-content'); } catch {}
  add('link', { rel: 'apple-touch-icon', href: '/icon-192.png' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  window.addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); deferred = e; });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
export const canInstall = () => !!deferred;
export async function promptInstall() {
  if (!deferred) return;
  deferred.prompt();
  try { await deferred.userChoice; } catch {}
  deferred = null;
}
/* ---------- Utilitarios da interface (v3) ---------- */
let _action = '';
export const setAction = (a: string) => { _action = a; };
export const takeAction = () => { const a = _action; _action = ''; return a; };
export const emit = (n: string) => { if (Platform.OS === 'web') window.dispatchEvent(new Event('cresgate-' + n)); };
export const openSearch = () => emit('search');
export const toast = (msg: string) => { if (Platform.OS === 'web') window.dispatchEvent(new CustomEvent('cresgate-toast', { detail: msg })); };
export const readFlag = (k: string) => { try { return localStorage.getItem('cresgate-' + k) === '1'; } catch { return false; } };
export const setFlag = (k: string, v = true) => { try { if (v) localStorage.setItem('cresgate-' + k, '1'); else localStorage.removeItem('cresgate-' + k); } catch {} };
export const inviteLink = (mid: string) => `${origin()}/?join=${mid}`;
/* ---------- Padrao visual das redes (cor, icone e ordem fixos) ---------- */
const nn = (s?: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const NET_STYLE: [string, string, string][] = [
  ['celebr', '#CA8A04', 'sunny-outline'],
  ['conectad', '#65A30D', 'link-outline'],
  ['joven', '#7C3AED', 'flame-outline'],
  ['homen', '#1D4ED8', 'man-outline'],
  ['mulher', '#DB2777', 'woman-outline'],
  ['casai', '#E11D48', 'heart-outline'],
  ['casal', '#E11D48', 'heart-outline'],
  ['adolesc', '#0284C7', 'rocket-outline'],
  ['kids', '#D97706', 'happy-outline'],
  ['crianc', '#D97706', 'happy-outline'],
  ['louvor', '#4F46E5', 'musical-notes-outline'],
  ['midia', '#059669', 'videocam-outline'],
  ['recep', '#0D9488', 'hand-left-outline'],
  ['interces', '#A21CAF', 'hand-right-outline'],
  ['limpeza', '#0891B2', 'sparkles-outline'],
  ['cozinha', '#C2410C', 'restaurant-outline'],
];
const NET_FALL = ['#475569', '#7C2D12', '#166534', '#86198F', '#0F766E', '#9A3412'];
export function netTheme(name?: string) {
  const n = nn(name);
  const f = NET_STYLE.find(([k]) => n.includes(k));
  if (f) return { color: f[1], icon: f[2] };
  return { color: name ? NET_FALL[hue(name) % NET_FALL.length] : '#64748B', icon: 'git-network-outline' };
}
export const netIcon = (name?: string) => netTheme(name).icon;
const NET_ORDER = ['celebr', 'conectad', 'joven', 'homen', 'mulher', 'casai', 'casal', 'adolesc', 'kids', 'crianc', 'louvor', 'midia', 'recep', 'interces', 'limpeza', 'cozinha'];
export function sortNets<T extends { name: string }>(list: T[]): T[] {
  const idx = (x: T) => { const i = NET_ORDER.findIndex((k) => nn(x.name).includes(k)); return i < 0 ? 99 : i; };
  return [...list].sort((a, b) => idx(a) - idx(b) || a.name.localeCompare(b.name));
}
/* ---------- Compartilhar pelo menu nativo do celular ---------- */
export async function shareNative(text: string, title = 'Cresgate') {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && (navigator as any).share) {
    try { await (navigator as any).share({ title, text }); return; } catch (e: any) { if (e && e.name === 'AbortError') return; }
  }
  openUrl('https://wa.me/?text=' + encodeURIComponent(text));
}