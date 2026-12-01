# Modelo de dados (Firestore)

Região: southamerica-east1. Todos os dados de um ministério ficam sob `ministries/{mid}`.

| Caminho | Campos principais |
|---|---|
| `users/{uid}` | name, email, photoURL, fcmTokens[] |
| `ministries/{mid}` | name, ownerId, plan ('free'\|'plus'\|'full'), inviteCode, createdAt |
| `ministries/{mid}/members/{uid}` | name, role (função: Vocal, Bateria...), access ('leader'\|'member'), bday ('MM-DD') |
| `ministries/{mid}/songs/{id}` | title, artist, key, cifra, letra, video, audio |
| `ministries/{mid}/schedules/{id}` | title, date ('AAAA-MM-DD'), time, songIds[], memberIds[], conf {uid: bool} |
| `ministries/{mid}/notices/{id}` | text, createdAt, authorUid |
| `ministries/{mid}/unavailability/{id}` | uid, date, reason |
| `ministries/{mid}/messages/{id}` | uid, text, createdAt |

## Regras de acesso
- Só participantes (documento em `members/{uid}`) leem os dados do ministério.
- Só líderes criam e editam escalas, músicas, avisos e membros.
- Cada membro altera apenas a própria confirmação de presença (`schedules.conf.{uid}`).
- Indisponibilidades e mensagens: cada pessoa cria as próprias; líderes podem excluir qualquer uma.
- Entrada por convite (`inviteCode`) será uma Cloud Function, pois cliente nenhum cria membro por conta própria.

## Observações
- "Mais tocadas" é calculada contando em quantas escalas cada música aparece.
- Planos e limites (ex.: nº de músicas) são validados por Cloud Function.
