import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

let env;
const M = 'ministries/m1';
const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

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
    await setDoc(doc(db, M), { name: 'Igreja Teste', ownerId: 'admin', memberUids: ['admin', 'lider', 'membro'], leaderUids: ['admin'] });
    await setDoc(doc(db, M + '/networks/n1'), { name: 'Jovens', leaderUids: ['lider'] });
    await setDoc(doc(db, M + '/networks/n2'), { name: 'Louvor', leaderUids: [] });
    await setDoc(doc(db, M + '/members/md_admin'), { name: 'Admin', uid: 'admin', email: 'admin@teste.com' });
    await setDoc(doc(db, M + '/members/md_lider'), { name: 'Lider', uid: 'lider', email: 'lider@teste.com' });
    await setDoc(doc(db, M + '/members/md_membro'), { name: 'Membro', uid: 'membro', email: 'membro@teste.com', phone: '' });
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
test('estranho entra pelo codigo como membro, mas NAO se torna lider', async () => {
  await assertSucceeds(updateDoc(doc(as('estranho'), M), { memberUids: ['admin', 'lider', 'membro', 'estranho'] }));
});
test('estranho NAO se promove a lider ao entrar', async () => {
  await assertFails(updateDoc(doc(as('estranho'), M), { memberUids: ['admin', 'lider', 'membro', 'estranho'], leaderUids: ['estranho'] }));
});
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
test('COMPORTAMENTO CONHECIDO: qualquer pessoa logada le o documento do ministerio se souber o codigo', async () => {
  await assertSucceeds(getDoc(doc(as('estranho'), M)));
});