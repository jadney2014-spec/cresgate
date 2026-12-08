# Revisão de segurança (regras do Firestore e app)

Feita sobre a versão atual. Os testes em `tests/rules.test.mjs` cobrem os itens marcados com (T).

## Corrigido agora
- Apagar o ministério esquecia os links de confirmação (`rsvp`). Agora são apagados junto.
- Backup manual em JSON (Administração > Ministério) para quem ainda não tem backup automático.
- Aceite dos Termos e da Política no cadastro; botão "Excluir minha conta".

## Precisa ser tratado antes de abrir para outras igrejas
1. **ALTA. Dados pessoais visíveis a todos os membros.** Endereço, estado civil, batismo e observações ficam no cadastro que qualquer membro do ministério consegue ler. Mover esses campos para uma subcoleção privada (`private`), legível só por administradores e líderes. Nome, função e aniversário podem continuar visíveis.
2. **ALTA. Código de convite = ID do ministério.** Não dá para trocar nem revogar. Se vazar, qualquer pessoa entra (T). Criar um `inviteCode` próprio, renovável, e fazer a entrada por Cloud Function.
3. **MÉDIA. Documento do ministério legível por qualquer pessoa logada que souber o ID** (nome e IDs de líderes). (T) Resolve com a entrada por Cloud Function.
4. **MÉDIA. Links de confirmação sem validade.** Quem tem o link responde pela pessoa para sempre. Adicionar expiração e revogação.
5. **MÉDIA. Exclusão do ministério feita pelo navegador em lotes.** Pode ficar incompleta se a conexão cair. Mover para Cloud Function.
6. **BAIXA. Campos sem validação de tipo e tamanho** (ex.: nome nas mensagens). Validar nas regras.
7. **BAIXA. Sem App Check nem limite de abuso.** Ativar App Check e alertas de orçamento.
8. **Sem backup automático.** Exige o plano Blaze (backups agendados do Firestore).

## LGPD (resumo)
- Participar de uma igreja revela convicção religiosa, que é **dado pessoal sensível** (art. 5º, II e art. 11). Exige base legal adequada e, em geral, consentimento específico. Quem decide sobre os dados é a igreja (controladora); a plataforma opera os dados.
- **Menores de 18 anos** exigem consentimento de um responsável (art. 14). Atenção ao cadastrar adolescentes e crianças.
- O texto da Política e dos Termos em `app/public/` é um **rascunho**. Faça revisão com advogado antes de publicar.