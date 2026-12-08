import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

let env;
const M = 'ministries/m1';
const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const ALL = ['admin', 'lider', 'membro'];

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cresgate',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, M), { name: 'Igreja Teste', ownerId: 'admin', memberUids: ALL, leaderUids: ['admin'], inviteCode: 'code1' });
    await setDoc(doc(db, 'ministries/m2'), { name: 'Outra', ownerId: 'x', memberUids: ['x'], leaderUids: ['x'] });
    await setDoc(doc(db, 'invites/code1'), { ministryId: 'm1', createdBy: 'admin' });
    await setDoc(doc(db, 'invites/outro2'), { ministryId: 'm2', createdBy: 'x' });
    await setDoc(doc(db, M + '/networks/n1'), { name: 'Jovens', leaderUids: ['lider'] });
    await setDoc(doc(db, M + '/networks/n2'), { name: 'Louvor', leaderUids: [] });
    await setDoc(doc(db, M + '/members/md_admin'), { name: 'Admin', uid: 'admin', email: 'admin@teste.com' });
    await setDoc(doc(db, M + '/members/md_lider'), { name: 'Lider', uid: 'lider', email: 'lider@teste.com' });
    await setDoc(doc(db, M + '/members/md_membro'), { name: 'Membro', uid: 'membro', email: 'membro@teste.com', phone: '' });
    await setDoc(doc(db, M + '/private/md_membro'), { address: 'Rua A', notes: 'obs A' });
    await setDoc(doc(db, M + '/private/md_lider'), { address: 'Rua B' });
    await setDoc(doc(db, M + '/schedules/s1'), { title: 'Culto', date: '2099-01-01', start: '18:00', end: '20:00', memberIds: ['md_membro'], networkId: 'n1', conf: {} });
    await setDoc(doc(db, M + '/rsvp/tok1'), { scheduleId: 's1', memberId: 'md_membro', memberName: 'Membro', status: 'pending', reason: '', networkId: 'n1', title: 'Culto' });
  });
});

const sched = (networkId) => ({ title: 'Novo', date: '2099-02-01', start: '18:00', end: '20:00', memberIds: [], networkId, conf: {} });

test('estranho NAO le membros nem escalas', async () => {
  await assertFails(getDoc(doc(as('estranho'), M + '/members/md_admin')));
  await assertFails(getDoc(doc(as('estranho'), M + '/schedules/s1')));
});
test('sem login NAO le nada do ministerio', async () => {
  await assertFails(getDoc(doc(anon(), M + '/schedules/s1')));
  await assertFails(getDoc(doc(anon(), M + '/messages/x')));
});
test('membro le escalas', async () => {
  await assertSucceeds(getDoc(doc(as('membro'), M + '/schedules/s1')));
});
test('membro comum NAO cria escala', async () => {
  await assertFails(addDoc(collection(as('membro'), M + '/schedules'), sched('n1')));
});
test('lider de area cria escala so na propria area', async () => {
  await assertSucceeds(addDoc(collection(as('lider'), M + '/schedules'), sched('n1')));
  await assertFails(addDoc(collection(as('lider'), M + '/schedules'), sched('n2')));
});
test('membro confirma so a propria presenca', async () => {
  await assertSucceeds(updateDoc(doc(as('membro'), M + '/schedules/s1'), { 'conf.membro': true }));
  await assertFails(updateDoc(doc(as('membro'), M + '/schedules/s1'), { 'conf.admin': true }));
});
test('link de confirmacao: le e responde sem login, mas nao lista nem altera outros campos', async () => {
  await assertSucceeds(getDoc(doc(anon(), M + '/rsvp/tok1')));
  await assertFails(getDocs(collection(anon(), M + '/rsvp')));
  await assertSucceeds(updateDoc(doc(anon(), M + '/rsvp/tok1'), { status: 'yes', reason: '' }));
  await assertFails(updateDoc(doc(anon(), M + '/rsvp/tok1'), { memberId: 'md_admin' }));
  await assertFails(updateDoc(doc(anon(), M + '/rsvp/tok1'), { status: 'hack' }));
});
test('so administrador apaga o ministerio', async () => {
  await assertFails(deleteDoc(doc(as('membro'), M)));
  await assertFails(deleteDoc(doc(as('lider'), M)));
  await assertSucceeds(deleteDoc(doc(as('admin'), M)));
});
test('membro NAO vira lider', async () => {
  await assertFails(updateDoc(doc(as('membro'), M), { leaderUids: ['admin', 'membro'] }));
});

// ---------- Convites ----------
test('estranho NAO le o documento do ministerio nem sabendo o ID', async () => {
  await assertFails(getDoc(doc(as('estranho'), M)));
  await assertFails(getDoc(doc(anon(), M)));
});
test('entrar SEM convite valido e bloqueado (sem codigo, codigo inexistente ou de outro ministerio)', async () => {
  const novos = [...ALL, 'estranho'];
  await assertFails(updateDoc(doc(as('estranho'), M), { memberUids: novos }));
  await assertFails(updateDoc(doc(as('estranho'), M), { memberUids: novos, joinCode: 'nao-existe' }));
  await assertFails(updateDoc(doc(as('estranho'), M), { memberUids: novos, joinCode: 'outro2' }));
});
test('entrar COM convite valido funciona, mas sem virar lider nem trazer outra pessoa junto', async () => {
  const novos = [...ALL, 'estranho'];
  await assertFails(updateDoc(doc(as('estranho'), M), { memberUids: novos, joinCode: 'code1', leaderUids: ['estranho'] }));
  await assertFails(updateDoc(doc(as('estranho'), M), { memberUids: [...novos, 'amigo'], joinCode: 'code1' }));
  await assertSucceeds(updateDoc(doc(as('estranho'), M), { memberUids: novos, joinCode: 'code1' }));
});
test('convite revogado (apagado) deixa de funcionar', async () => {
  await assertSucceeds(deleteDoc(doc(as('admin'), 'invites/code1')));
  await assertFails(updateDoc(doc(as('estranho'), M), { memberUids: [...ALL, 'estranho'], joinCode: 'code1' }));
});
test('convites: so administrador cria e apaga; le-se so com o codigo, sem listar', async () => {
  await assertFails(setDoc(doc(as('membro'), 'invites/novo'), { ministryId: 'm1' }));
  await assertSucceeds(setDoc(doc(as('admin'), 'invites/novo'), { ministryId: 'm1', createdBy: 'admin' }));
  await assertFails(deleteDoc(doc(as('membro'), 'invites/novo')));
  await assertSucceeds(getDoc(doc(as('estranho'), 'invites/code1')));
  await assertFails(getDocs(collection(as('estranho'), 'invites')));
  await assertFails(setDoc(doc(as('admin'), 'invites/invasor'), { ministryId: 'm2' }));
});
test('estranho NAO cria cadastro de membro por conta propria', async () => {
  await assertFails(setDoc(doc(as('estranho'), M + '/members/x'), { name: 'X', uid: 'estranho' }));
});

// ---------- Dados privados ----------
test('dados privados: so administrador e a propria pessoa leem; so administrador grava', async () => {
  await assertFails(getDoc(doc(as('membro'), M + '/private/md_lider')));
  await assertSucceeds(getDoc(doc(as('membro'), M + '/private/md_membro')));
  await assertFails(getDoc(doc(as('lider'), M + '/private/md_membro')));
  await assertSucceeds(getDoc(doc(as('admin'), M + '/private/md_membro')));
  await assertSucceeds(setDoc(doc(as('admin'), M + '/private/md_novo'), { address: 'x' }));
  await assertFails(setDoc(doc(as('membro'), M + '/private/md_membro'), { address: 'hack' }));
  await assertFails(getDocs(collection(as('membro'), M + '/private')));
  await assertFails(getDoc(doc(as('estranho'), M + '/private/md_membro')));
});

// ---------- Demais ----------
test('membro edita o proprio telefone, mas NAO o e-mail nem o cadastro dos outros', async () => {
  await assertSucceeds(updateDoc(doc(as('membro'), M + '/members/md_membro'), { phone: '61999990000' }));
  await assertFails(updateDoc(doc(as('membro'), M + '/members/md_membro'), { email: 'outro@teste.com' }));
  await assertFails(updateDoc(doc(as('membro'), M + '/members/md_lider'), { phone: '1' }));
});
test('indisponibilidade: so para si mesmo', async () => {
  const col = (u) => collection(as(u), M + '/unavailability');
  await assertSucceeds(addDoc(col('membro'), { memberId: 'md_membro', date: '2099-03-01', createdBy: 'membro' }));
  await assertFails(addDoc(col('membro'), { memberId: 'md_lider', date: '2099-03-01', createdBy: 'membro' }));
});
test('mensagens: nao se passa por outra pessoa', async () => {
  const col = collection(as('membro'), M + '/messages');
  await assertSucceeds(addDoc(col, { uid: 'membro', name: 'Membro', text: 'oi' }));
  await assertFails(addDoc(col, { uid: 'admin', name: 'Admin', text: 'oi' }));
});