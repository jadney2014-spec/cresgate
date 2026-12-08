import { User, deleteUser } from 'firebase/auth';
import { Ministry, leadersOf, leaveMinistry } from './data';
import { confirmar, toast } from './extra';

export async function askDeleteAccount(user: User, ministries: Ministry[]) {
  const sole = ministries.find((m) => { const l = leadersOf(m); return l.includes(user.uid) && l.length <= 1; });
  if (sole) { toast(`Você é o único administrador de “${sole.name}”. Torne outra pessoa administradora ou apague o ministério antes.`); return; }
  const last = new Date(user.metadata.lastSignInTime || 0).getTime();
  if (Date.now() - last > 4 * 60 * 1000) { toast('Por segurança, saia da conta, entre de novo e repita em seguida.'); return; }
  if (!confirmar('Excluir sua conta de acesso? Você sai de todos os ministérios e não poderá mais entrar com este login. O cadastro feito pela igreja (nome, telefone etc.) continua com a igreja; para apagá-lo, peça ao administrador. Esta ação não pode ser desfeita.')) return;
  try {
    for (const m of ministries) await leaveMinistry(m, user.uid).catch(() => {});
    await deleteUser(user);
    toast('Conta excluída.');
  } catch (e: any) {
    toast(e?.code === 'auth/requires-recent-login' ? 'Por segurança, saia da conta, entre de novo e repita.' : 'Não foi possível excluir a conta.');
  }
}