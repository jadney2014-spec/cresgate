# Roteiro para virar produto

## 1. Estabilizar
- [ ] (Você) Criar o projeto Firebase de PRODUÇÃO: Authentication (e-mail/senha e Google), Firestore em southamerica-east1 (modo produção), Hosting e app web
- [ ] (Você) Criar `app/.env.prod` com o firebaseConfig de produção
- [ ] (Você) `powershell -ExecutionPolicy Bypass -File scripts\set-prod.ps1 -Id SEU-ID-PROD`
- [ ] (Você) Rodar os testes das regras: `cd tests`, `npm install`, `npm test` (precisa de Java)
- [ ] (Você + advogado) Revisar e preencher Política de Privacidade e Termos
- [ ] (Você) Alerta de orçamento no Google Cloud
- [ ] (Eu) Corrigir os itens ALTA da revisão de segurança

## 2. Piloto (2 a 4 semanas)
- [ ] Um grupo pequeno (ex.: Louvor) usando de verdade
- [ ] Seguir o roteiro de teste e anotar problemas
- [ ] Baixar backup JSON semanal

## 3. Fundação do SaaS
- [ ] (Você) Plano Blaze + CNPJ (contador) + conta em provedor de pagamentos brasileiro (Pix, cartão, boleto)
- [ ] (Você) Definir preço e limites (por membros? por áreas?) e período de teste
- [ ] (Eu) Cloud Functions: entrada por convite, exclusão segura, limites por plano, lembretes agendados
- [ ] (Eu) Cadastro autônomo de igreja, planos, painel de administrador geral
- [ ] (Eu) Marca própria do produto (nome, domínio, logo). "Cresgate" é o nome da sua igreja

## 4. Android (Google Play)
- [ ] (Você) Conta Google Play (taxa única) e perfil de desenvolvedor
- [ ] (Eu) Adaptar o app para celular (login com Google, push, arquivos) e gerar o build com Expo EAS
- [ ] (Você) Teste fechado: 12 testadores por 14 dias seguidos
- [ ] (Você) Capturas de tela, descrição e formulário de segurança de dados

## 5. iPhone, push e WhatsApp
- [ ] (Você) Conta Apple Developer (anual)
- [ ] (Eu) Build iOS, push (FCM) e avisos automáticos
- [ ] (Você) Número dedicado e conta Meta Business para a API oficial do WhatsApp
- [ ] Primeiras igrejas parceiras com preço reduzido

## 6. Divulgar
- [ ] Só depois de 3 a 5 igrejas usando sem problemas