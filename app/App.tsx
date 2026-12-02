import { useEffect, useState } from 'react';
import { Button, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import { collection, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from './src/firebase';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const add = (t: string) => setLog((l) => [t, ...l]);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  const run = async (nome: string, fn: () => Promise<string | void>) => {
    try {
      const r = await fn();
      add(`OK: ${nome}${r ? ' -> ' + r : ''}`);
    } catch (e: any) {
      add(`ERRO em ${nome}: ${e.code || e.message}`);
    }
  };

  const criarConta = () =>
    run('criar conta', async () => {
      await createUserWithEmailAndPassword(auth, email.trim(), senha);
    });

  const entrar = () =>
    run('entrar', async () => {
      await signInWithEmailAndPassword(auth, email.trim(), senha);
    });

  const criarMinisterio = () =>
    run('criar ministério', async () => {
      if (!user) throw new Error('Entre primeiro');
      const ref = doc(collection(db, 'ministries'));
      const batch = writeBatch(db);
      batch.set(ref, {
        name: 'Ministério de teste',
        ownerId: user.uid,
        plan: 'free',
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'ministries', ref.id, 'members', user.uid), {
        name: user.email,
        role: 'Líder',
        access: 'leader',
        bday: '01-01',
      });
      await batch.commit();
      const lido = await getDoc(ref);
      return `lido do banco: "${lido.data()?.name}" (id ${ref.id})`;
    });

  return (
    <ScrollView contentContainerStyle={s.box}>
      <Text style={s.h}>Teste do Cresgate</Text>
      <Text>{user ? `Logado como ${user.email}` : 'Ninguém logado'}</Text>

      {!user && (
        <>
          <TextInput style={s.in} placeholder="E-mail" autoCapitalize="none" value={email} onChangeText={setEmail} />
          <TextInput style={s.in} placeholder="Senha (mín. 6)" secureTextEntry value={senha} onChangeText={setSenha} />
          <View style={s.row}>
            <Button title="Criar conta" onPress={criarConta} />
            <Button title="Entrar" onPress={entrar} />
          </View>
        </>
      )}

      {user && (
        <View style={s.row}>
          <Button title="Criar ministério de teste" onPress={criarMinisterio} />
          <Button title="Sair" onPress={() => signOut(auth)} />
        </View>
      )}

      {log.map((l, i) => (
        <Text key={i} style={l.startsWith('ERRO') ? s.err : s.ok}>{l}</Text>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  box: { padding: 24, gap: 12, maxWidth: 480, width: '100%', alignSelf: 'center' },
  h: { fontSize: 22, fontWeight: '700' },
  in: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 10 },
  row: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  ok: { color: '#1f7a4d' },
  err: { color: '#b3261e' },
});