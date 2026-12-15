# LIFEOS

Hábitos, metas, tarefas, finanças, alimentação, gamificação e estatísticas num só app.
**Gratuito, sem anúncios, sem conta, sem servidor.** Os dados ficam no seu dispositivo (IndexedDB) e o app funciona offline.

> Visual: tema escuro de alto contraste com acento verde-limão, cartões densos, anéis e barras de progresso.
> Nome, logotipo e identidade são próprios do LIFEOS. O site de referência (lp.unstop.site) não pôde ser
> analisado em detalhe (ver "Limitações" no fim deste arquivo).

---

## Jeito mais rápido (sem instalar nada)

Abra o arquivo **`LIFEOS-arquivo-unico.html`** com duplo clique no Chrome/Edge/Firefox. Pronto.
(Nesse modo não há instalação na tela inicial nem service worker; para isso use o PWA abaixo.)

## Instalar como app (PWA) — celular e computador

O PWA precisa ser servido por **HTTPS** (ou `localhost`). Opções gratuitas:

1. **Hospedar a pasta `dist/`** em qualquer serviço estático gratuito:
   - *GitHub Pages*, *Cloudflare Pages* ou *Netlify* (arraste a pasta `dist/` na tela de deploy).
2. Abra o endereço no celular:
   - **Android/Chrome:** menu ⋮ → *Instalar app* (ou use o botão em Configurações → Instalar).
   - **iPhone/Safari:** Compartilhar → *Adicionar à Tela de Início*.
   - **Computador (Chrome/Edge):** ícone de instalar na barra de endereço.
3. Depois da primeira visita o app abre **offline**.

Testar localmente: `cd dist && python3 -m http.server 8080` e abrir `http://localhost:8080`.

## Rodar o código-fonte

Requer Node.js 20+.

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:5173
npm run build      # gera dist/ (PWA pronto para publicar)
npm run preview    # serve o build para testar PWA/offline
npm test           # testes unitários (vitest)
npm run single     # gera dist-single/index.html (arquivo único)
```

Teste ponta a ponta no navegador (Playwright para Python + Chrome):

```bash
pip install playwright && npm run build && (cd dist && python3 -m http.server 4173 &) && python3 tests/e2e.py
```

## Sincronização entre celular e computador (EXPERIMENTAL)

> **Status honesto:** o motor de sincronização está implementado e testado com um servidor simulado (testes automatizados com dois aparelhos), mas **ainda não foi validado contra um Firebase real** e tem uma falha conhecida: ao reabrir o app, a sincronização pode iniciar antes dos dados locais carregarem e enviar exclusões indevidas. **Não ligue a sincronização com dados importantes sem antes fazer um backup** (Configurações › Dados e backup). Sem configuração, o app funciona exatamente como antes, 100% local.

Como funciona: cada aparelho guarda tudo localmente (funciona offline) e, se você ligar a sincronização, envia/recebe as mudanças pela **sua própria conta gratuita do Firebase** (Authentication + Firestore). Conflitos: vale a alteração mais recente de cada item; dois aparelhos editando itens diferentes nunca se sobrescrevem; exclusões se propagam.

Passo a passo (uma vez só):
1. Acesse <https://console.firebase.google.com>, entre com sua conta Google e **Criar projeto** (pode desativar o Analytics).
2. **Authentication › Vamos começar › E-mail/senha** → ativar e salvar.
3. **Firestore Database › Criar banco de dados** (modo produção, qualquer região). Na aba **Regras**, cole o conteúdo do arquivo `firestore.rules` e publique.
4. **Configurações do projeto › Geral › Seus apps › `</>` (Web)** → registre o app e copie o bloco `firebaseConfig`.
5. No LIFEOS: **Configurações › Sincronização** → cole o bloco, informe e-mail e senha e toque em **Criar conta**. No outro aparelho, use o **mesmo bloco, e-mail e senha** e toque em **Entrar** (ou, na tela inicial, "Já uso o LIFEOS em outro aparelho").
6. Use o botão **Testar conexão** para conferir leitura/gravação.

Observações: use o PWA hospedado em HTTPS (ex.: Netlify Drop) — o login do Firebase pode não funcionar abrindo o HTML por `file://`. Com a sincronização ligada, **apagar tudo / restaurar backup / carregar exemplos vale para todos os aparelhos**.

## APK Android

O projeto já inclui o app Android (Capacitor) em `android/`. **O APK não vem pronto neste pacote** porque ele não pôde ser compilado no ambiente em que o app foi criado (sem Android SDK). Duas formas gratuitas de gerar:

**A) GitHub Actions (sem instalar nada):** suba o projeto para um repositório no GitHub → aba *Actions* → *Gerar APK Android* → *Run workflow*. Ao terminar, baixe `LIFEOS-apk` (contém `app-debug.apk`, instalável direto; ative "instalar apps desconhecidos" no Android).

**B) No seu computador:** instale o [Android Studio](https://developer.android.com/studio) e rode:
```bash
npm install
npm run android:sync
npm run android:open     # no Android Studio: Build > Build APK(s)
```
Alternativa sem Android Studio: publique o PWA em HTTPS e gere o APK em [pwabuilder.com](https://www.pwabuilder.com).

## Como o app funciona

| Módulo | O que tem |
|---|---|
| **Início** | Progresso do dia (hábitos + tarefas), sequência, gráficos de 7 e 14 dias, finanças do mês, calorias/macros, metas |
| **Hábitos** | Ilimitados; frequência diária, dias da semana ou X vezes/semana; lembrete; sequência atual e recorde; calendário de consistência (toque num dia para marcar/desmarcar); taxa 7/30/90 dias; histórico |
| **Tarefas** | Prazo, prioridade, categoria, recorrência (diária/semanal/mensal), visão lista e calendário; a aba Hoje separa **Hoje / Vencidas / Concluídas**; histórico |
| **Metas** | Curto/médio/longo prazo, prazo, etapas, submetas, % automático (ou manual sem etapas), gráfico de evolução |
| **Finanças** | Botões Gasto / Receita / Meta, saldo total e reservado em metas, orçamento por categoria (alerta ao estourar), metas financeiras com imagem e "Contribuir", gráficos |
| **Treinos** | Fichas com exercícios e séries (kg × repetições), modo execução com barra de progresso, cronômetro (pausar/zerar), "Finalizar treino" e histórico. A aba **Dieta** abre a Alimentação |
| **Alimentação** | Refeições por tipo (tabela Item/Prot/Carb/Gord), kcal, metas nutricionais, histórico 14 dias e **gasto diário estimado** (BMR/TDEE, Mifflin-St Jeor; dados só neste aparelho). Também acessível pelo Perfil |
| **Perfil** | Nível e XP, atalhos para Gerenciar hábitos, Alimentação, Conquistas, Estatísticas e Configurações |
| **Conquistas** | XP, níveis, 15 medalhas, desafios semanais, recompensas que você cria e resgata com XP |
| **Estatísticas** | Diário (14 dias), semanal (12 semanas), mensal (6 meses); evolução por hábito; histórico geral |
| **Configurações** | Perfil e foto, tema claro/escuro/sistema, lembretes, backup JSON, exportação CSV, apagar dados |

### Regras de XP
Hábito +10 · Tarefa +10/20/30 (baixa/média/alta) · Etapa de meta +15 · Meta concluída +100 · Refeição +5 (máx. 4/dia) · Lançamento financeiro +3 (máx. 3/dia).
Desmarcar uma ação remove o XP correspondente. Nível N exige `60·(N−1)²` XP. Desafios semanais dão XP extra.

### Dados e privacidade
Tudo fica no IndexedDB do navegador, sem envio a servidores. **Faça backups** (Configurações → Exportar backup): limpar os dados do navegador apaga o app. Há um diário de escrita (`lifeos-wal`) que garante que ações recentes não se percam se a página fechar no meio de uma gravação.

### Lembretes
Funcionam com o app aberto ou instalado (a notificação dispara no horário do hábito). Navegadores podem pausar abas/apps inativos; não há servidor de push (por ser 100% gratuito e offline).

## Estrutura

```
src/lib/      store (estado), db (IndexedDB + diário), logic (regras/cálculos), actions (XP), demo
src/pages/    Dashboard, Habits, Goals, Tasks, Finance, Nutrition, Rewards, Stats, Settings
src/components/  UI base, Layout/navegação, Calendar, Onboarding, Logo
tests/        logic.test.ts (unitário) e e2e.py (navegador)
android/      projeto Capacitor      .github/workflows/android-apk.yml   gerador de APK
```

Tecnologias: React 19, TypeScript, Tailwind CSS 3, Vite, Recharts, idb (IndexedDB), vite-plugin-pwa (Workbox), Capacitor. Todas gratuitas e de código aberto.

## Limitações conhecidas

- **Referência visual:** `lp.unstop.site` é renderizada por JavaScript e não foi acessível ao ambiente de desenvolvimento (só metadados: "UNSTOP, NO COMFORT, NO EXCUSES"). O design segue esse tom (disciplina/intensidade), **não** é uma cópia fiel de telas do Unstop. Com prints do app, o visual pode ser aproximado.
- **APK:** não foi compilado aqui (sem Android SDK). O projeto Android e o workflow de build estão prontos (ver "APK Android").
- **Dados só no dispositivo:** não há sincronização entre aparelhos; use backup/restauração para migrar.
- **Lembretes:** sem servidor de push; só disparam com o app aberto/instalado e ativo.
- **Valores de alimentos:** os atalhos de refeição são aproximações; informe seus próprios valores.
- **Testado no Chrome (Chromium)**; Safari/Firefox não foram testados automaticamente.

## Navegação (celular e computador)
O layout é o mesmo do app de referência nos dois: uma coluna centralizada com a barra inferior de 6 itens — **Hábitos · Tarefas · Treinos · Finanças · Metas · Perfil**. No computador a semana de hábitos mostra os 7 dias lado a lado. Conquistas, Estatísticas, Alimentação, Gerenciar hábitos e Configurações ficam a um toque, dentro do Perfil.
