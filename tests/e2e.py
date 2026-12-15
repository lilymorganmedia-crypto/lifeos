"""Teste ponta a ponta do LIFEOS (Playwright). Uso: python3 tests/e2e.py [URL]"""
import asyncio, json, os, re, sys, tempfile
from playwright.async_api import async_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173/"
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
SHOTS = os.environ.get("SHOTS", "/tmp/shots")
os.makedirs(SHOTS, exist_ok=True)
results, errors = [], []

PAGE = {}
async def step(name, fn):
    try:
        if "pg" in PAGE:
            for _ in range(3):
                await PAGE["pg"].keyboard.press("Escape")
    except Exception: pass
    try:
        await fn(); results.append((name, True, ""))
    except Exception as e:
        results.append((name, False, " | ".join(l.strip() for l in str(e).strip().splitlines()[:9])[:700] if str(e).strip() else repr(e)))

def norm(s): return s.replace("\xa0", " ")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME if os.path.exists(CHROME) else None, args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 1280, "height": 820}, locale="pt-BR", timezone_id="America/Sao_Paulo", accept_downloads=True)
        await ctx.grant_permissions(["notifications"], origin=URL.rstrip("/"))
        pg = await ctx.new_page()
        pg.set_default_timeout(5000)
        PAGE["pg"] = pg
        ctx.set_default_timeout(5000)
        pg.on("console", lambda m: errors.append(f"console: {m.text}") if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        downloads = []
        pg.on("download", lambda d: downloads.append(d))
        dlg = lambda t: pg.get_by_role("dialog", name=t)
        async def text(): return norm(await pg.inner_text("body"))
        ROUTES = {"Início": "/", "Hábitos": "/habitos", "Alimentação": "/alimentacao", "Conquistas": "/conquistas", "Estatísticas": "/estatisticas", "Configurações": "/config"}
        async def nav(label):
            # itens da barra inferior: clique real; os demais (acessados pelo Perfil): atalho pela rota
            if label in ("Tarefas", "Treinos", "Finanças", "Metas", "Perfil"):
                await pg.get_by_role("navigation", name="Navegação").get_by_role("link", name=label, exact=True).click()
            else:
                await pg.evaluate("h => { location.hash = h }", ROUTES[label])
                await pg.wait_for_timeout(250)
        async def confirm():
            d = dlg("Confirmar"); await d.locator("button:not([aria-label='Fechar'])").last.click()
        today = None

        # ---------- Onboarding ----------
        async def t_onboard():
            await pg.goto(URL); await pg.wait_for_selector("text=Sem desculpas.")
            await pg.get_by_placeholder("Seu nome").fill("Teste")
            await pg.get_by_role("button", name="Começar do zero").click()
            await pg.wait_for_selector("text=Execute o dia.")
            assert "Nenhum hábito para hoje" in await text()
        await step("Onboarding (começar do zero) e dashboard vazio", t_onboard)
        nonlocal_today = await pg.evaluate("new Date().toLocaleDateString('sv-SE')")
        yesterday = await pg.evaluate("(()=>{const d=new Date();d.setDate(d.getDate()-1);return d.toLocaleDateString('sv-SE')})()")
        today = nonlocal_today

        # ---------- Navegação ----------
        async def t_nav():
            for label, h1 in [("Hábitos", "Hábitos"), ("Tarefas", "Tarefas"), ("Metas", "Metas"), ("Finanças", "Finanças"), ("Alimentação", "Alimentação"), ("Conquistas", "Conquistas"), ("Estatísticas", "Estatísticas"), ("Configurações", "Configurações"), ("Início", None)]:
                await nav(label)
                if h1: await expect(pg.locator("h1").first).to_have_text(h1)
                else: await expect(pg.locator("h1").first).to_contain_text("Teste")
        await step("Navegação entre os 9 módulos (sidebar)", t_nav)

        # ---------- Hábitos ----------
        async def t_habit_create():
            await nav("Hábitos")
            await pg.get_by_role("button", name="Novo hábito", exact=True).click()
            d = dlg("Novo hábito")
            await d.get_by_role("button", name="Salvar").click()  # validação: nome vazio
            await expect(pg.get_by_text("Dê um nome ao hábito")).to_be_visible()
            await d.get_by_placeholder("Ex.: Ler 20 páginas").fill("Leitura Teste")
            await d.get_by_role("tab", name="X por semana").click()
            await d.get_by_label("Vezes por semana").fill("3")
            await d.get_by_role("tab", name="Diário").click()
            await d.get_by_label("Lembrete (opcional)").fill("07:30")
            await d.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_text("Leitura Teste")).to_be_visible()
        await step("Criar hábito (validação, frequência, lembrete)", t_habit_create)

        async def t_habit_weekdays():
            await pg.get_by_role("button", name="Novo hábito", exact=True).click()
            d = dlg("Novo hábito")
            await d.get_by_placeholder("Ex.: Ler 20 páginas").fill("Treino Teste")
            await d.get_by_role("tab", name="Dias da semana").click()
            for dia in ["seg", "qua", "sex"]:
                await d.get_by_role("button", name=dia, exact=True).click()   # seg/sex já marcados -> desmarca; alterna
            await d.get_by_role("tab", name="X por semana").click()
            await d.get_by_label("Vezes por semana").fill("4")
            await d.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_text("4x por semana")).to_be_visible()
        await step("Criar hábito semanal (4x por semana)", t_habit_weekdays)

        async def t_habit_toggle():
            await pg.get_by_role("checkbox", name="Concluir Leitura Teste").click()
            await expect(pg.get_by_role("checkbox", name="Desmarcar Leitura Teste")).to_be_visible()
            card = pg.locator("li", has=pg.get_by_text("Leitura Teste"))
            await expect(card.get_by_text("1 d", exact=True)).to_be_visible()  # sequência
            await pg.get_by_role("checkbox", name="Desmarcar Leitura Teste").click()
            await expect(pg.get_by_role("checkbox", name="Concluir Leitura Teste")).to_be_visible()
            await pg.get_by_role("checkbox", name="Concluir Leitura Teste").click()
        await step("Concluir/desmarcar hábito e sequência", t_habit_toggle)

        async def t_habit_edit():
            await pg.get_by_role("button", name="Abrir detalhes de Leitura Teste").click()
            d = pg.get_by_role("dialog").filter(has_text="Calendário de consistência")
            await expect(d.get_by_text("Histórico recente")).to_be_visible()
            await d.get_by_role("button", name="Editar").click()
            e = dlg("Editar hábito"); await e.get_by_placeholder("Ex.: Ler 20 páginas").fill("Leitura Editada")
            await e.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_text("Leitura Editada")).to_be_visible()
            await expect(pg.get_by_text("Leitura Teste")).to_have_count(0)
        await step("Editar hábito + detalhes/calendário/histórico", t_habit_edit)

        async def t_habit_calendar():
            await pg.get_by_role("button", name="Abrir detalhes de Leitura Editada").click()
            d = pg.get_by_role("dialog").filter(has_text="Calendário de consistência")
            await expect(d.get_by_role("button", name=f"{today}: feito")).to_be_visible()
            await d.get_by_role("button", name=f"{today}: feito").click()
            await expect(d.get_by_role("button", name=f"{today}: pendente")).to_be_visible()
            await d.get_by_role("button", name=f"{today}: pendente").click()
            await expect(d.get_by_role("button", name=f"{today}: feito")).to_be_visible()
            await d.get_by_role("button", name="Fechar").click()
        await step("Calendário de consistência marca/desmarca dia", t_habit_calendar)

        # ---------- Metas ----------
        async def t_goal():
            await nav("Metas")
            await pg.get_by_role("button", name="Nova meta", exact=True).click()
            await dlg("Nova meta").get_by_placeholder("Ex.: Correr 10 km").fill("Meta Teste")
            await dlg("Nova meta").get_by_role("button", name="Longo prazo").click()
            await dlg("Nova meta").get_by_role("button", name="Salvar").click()
            d = dlg("Meta Teste")
            for s in ["Etapa A", "Etapa B"]:
                await d.get_by_placeholder("Nova etapa").fill(s); await d.get_by_placeholder("Nova etapa").press("Enter")
            await expect(d.get_by_role("img", name="0%")).to_be_visible()
            await d.get_by_role("checkbox", name="Etapa Etapa A").click()
            await expect(d.get_by_role("img", name="50%")).to_be_visible()
            await d.get_by_role("button", name="+ sub").nth(1).click()
            await d.get_by_placeholder("Nova submeta").fill("Sub 1"); await d.get_by_placeholder("Nova submeta").press("Enter")
            await d.get_by_role("button", name="+ sub").nth(1).click()
            await d.get_by_placeholder("Nova submeta").fill("Sub 2"); await d.get_by_placeholder("Nova submeta").press("Enter")
            await d.get_by_role("checkbox", name="Submeta Sub 1").click()
            await expect(d.get_by_role("img", name="75%")).to_be_visible()   # (1 + 0,5)/2
            await d.get_by_role("checkbox", name="Submeta Sub 2").click()
            await expect(d.get_by_role("img", name="100%")).to_be_visible()
            await expect(d.get_by_text("Concluída em")).to_be_visible()
            await d.get_by_role("button", name="Fechar").click()
            await pg.get_by_role("tab", name="Concluídas").click()
            await expect(pg.get_by_text("Meta Teste")).to_be_visible()
        await step("Metas: etapas, submetas, % e conclusão", t_goal)

        async def t_goal_manual():
            await pg.get_by_role("tab", name="Ativas").click()
            await pg.get_by_role("button", name="Nova meta", exact=True).click()
            await dlg("Nova meta").get_by_placeholder("Ex.: Correr 10 km").fill("Meta Manual")
            await dlg("Nova meta").get_by_role("button", name="Salvar").click()
            d = dlg("Meta Manual")
            await d.get_by_label("Progresso manual").fill("40")
            await expect(d.get_by_role("img", name="40%")).to_be_visible()
            await d.get_by_role("button", name="Excluir").click(); await confirm()
            await expect(pg.get_by_text("Meta Manual")).to_have_count(0)
        await step("Meta com progresso manual + exclusão", t_goal_manual)

        # ---------- Tarefas ----------
        async def t_tasks():
            await nav("Tarefas")
            await pg.get_by_role("button", name="Nova", exact=True).click()
            d = dlg("Nova tarefa")
            await d.get_by_placeholder("O que precisa ser feito?").fill("Pagar boleto")
            await d.get_by_label("Prioridade").select_option("high")
            await d.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_text("Pagar boleto")).to_be_visible()
            await pg.get_by_role("checkbox", name="Concluir Pagar boleto").click()
            await expect(pg.get_by_role("checkbox", name="Reabrir Pagar boleto")).to_be_visible()
        await step("Criar e concluir tarefa (prioridade alta)", t_tasks)

        async def t_task_rec():
            await pg.get_by_role("button", name="Nova", exact=True).click()
            d = dlg("Nova tarefa")
            await d.get_by_placeholder("O que precisa ser feito?").fill("Estudar diário")
            await d.get_by_label("Prioridade").select_option("low")
            await d.get_by_label("Recorrência").select_option("daily")
            await d.get_by_role("button", name="Salvar").click()
            await pg.get_by_role("checkbox", name="Concluir Estudar diário").click()
            await pg.get_by_role("tab", name="Próximas").click()
            await expect(pg.get_by_text("Estudar diário")).to_be_visible()   # próxima ocorrência criada (amanhã)
            await pg.get_by_role("tab", name="Hoje").click()
        await step("Tarefa recorrente gera a próxima ocorrência", t_task_rec)

        async def t_task_overdue():
            await pg.get_by_role("button", name="Nova", exact=True).click()
            d = dlg("Nova tarefa")
            await d.get_by_placeholder("O que precisa ser feito?").fill("Atrasada teste")
            await d.get_by_label("Prazo").fill(yesterday)
            await d.get_by_role("button", name="Salvar").click()
            await pg.get_by_role("tab", name="Atrasadas").click()
            await expect(pg.get_by_text("Atrasada teste")).to_be_visible()
            await pg.get_by_role("button", name="Editar Atrasada teste").click()
            e = dlg("Editar tarefa"); await e.get_by_placeholder("O que precisa ser feito?").fill("Atrasada editada")
            await e.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_text("Atrasada editada")).to_be_visible()
        await step("Tarefas atrasadas + edição", t_task_overdue)

        async def t_task_cal():
            await pg.get_by_role("tab", name="Calendário").click()
            await expect(pg.get_by_role("button", name=re.compile(f"^{today}: [1-9]"))).to_be_visible()
            await pg.get_by_role("button", name=re.compile(f"^{today}:")).click()
            await expect(pg.get_by_text("Pagar boleto")).to_be_visible()
            await pg.get_by_role("tab", name="Lista").click()
            await pg.get_by_role("tab", name="Histórico").click()
            await expect(pg.get_by_text("Pagar boleto")).to_be_visible()
        await step("Calendário de tarefas e histórico", t_task_cal)

        # ---------- Finanças ----------
        async def t_fin():
            await nav("Finanças")
            await pg.get_by_role("button", name="Gasto", exact=True).click()
            d = dlg("Novo lançamento")
            await d.get_by_placeholder("0,00").fill("0"); await d.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_text("Informe um valor maior que zero")).to_be_visible()
            await d.get_by_placeholder("0,00").fill("100,10"); await d.get_by_role("button", name="Salvar").click()
            await pg.get_by_role("button", name="Receita", exact=True).click()
            d = dlg("Novo lançamento"); await d.get_by_role("tab", name="Receita").click()
            await d.get_by_placeholder("0,00").fill("1.000"); await d.get_by_role("button", name="Salvar").click()
            t = await text()
            assert "R$ 1.000,00" in t and "R$ 100,10" in t and "R$ 899,90" in t, "totais incorretos: " + re.findall(r"R\$ [\d\.,]+", t).__str__()
        await step("Lançamentos e cálculo (receitas 1.000 − despesas 100,10 = 899,90)", t_fin)

        async def t_budget():
            await pg.get_by_role("tab", name="Orçamento").click()
            await pg.get_by_role("button", name="Orçamento", exact=True).click()
            d = dlg("Novo orçamento"); await d.get_by_placeholder("0,00").fill("200"); await d.get_by_role("button", name="Salvar").click()
            card = pg.get_by_role("button", name="Editar orçamento Moradia")
            await expect(card).to_contain_text("50%"); await expect(card).to_contain_text("Resta R$ 99,90")
            await card.click(); d = dlg("Editar orçamento"); await d.get_by_placeholder("0,00").fill("50"); await d.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_role("button", name="Editar orçamento Moradia")).to_contain_text("Estourou R$ 50,10")
        await step("Orçamento: uso, saldo restante e estouro", t_budget)

        async def t_fgoal():
            await pg.get_by_role("tab", name="Metas").click()
            await pg.get_by_role("button", name="Meta financeira").click()
            d = dlg("Nova meta financeira"); await d.get_by_label("Título").fill("Viagem"); await d.get_by_label("Valor-alvo").fill("1000"); await d.get_by_role("button", name="Salvar").click()
            await pg.get_by_role("button", name="Depositar").click()
            d = dlg("Depositar na meta"); await d.get_by_placeholder("0,00").fill("250"); await d.get_by_role("button", name="Confirmar").click()
            t = await text(); assert "R$ 250,00" in t and "Faltam R$ 750,00" in t
        await step("Meta financeira e depósito", t_fgoal)

        async def t_tx_delete():
            await pg.get_by_role("tab", name="Lançamentos").click()
            await pg.get_by_role("button", name="Editar Moradia").click()
            await dlg("Editar lançamento").get_by_role("button", name="Excluir").click(); await confirm()
            await pg.get_by_role("tab", name="Visão geral").click()
            t = await text(); assert "R$ 1.000,00" in t and "R$ 0,00" in t, "saldo após exclusão"
        await step("Excluir lançamento recalcula saldo", t_tx_delete)

        # ---------- Alimentação ----------
        async def t_food():
            await nav("Alimentação")
            await pg.get_by_role("button", name="Refeição", exact=True).click()
            d = dlg("Registrar refeição")
            await d.get_by_placeholder("Ex.: Frango, arroz e salada").fill("Almoço teste")
            await d.get_by_label("Proteínas (g)").fill("40"); await d.get_by_label("Carboidratos (g)").fill("50"); await d.get_by_label("Gorduras (g)").fill("10")
            await d.get_by_text("Calcular kcal a partir dos macros").click()
            assert await d.get_by_label("Calorias (kcal)").input_value() == "450"
            await d.get_by_label("Calorias (kcal)").fill("500"); await d.get_by_role("button", name="Salvar").click()
            t = await text(); assert "Restam 1700 kcal" in t, "restante"
            await pg.get_by_role("button", name="Metas nutricionais").click()
            d = dlg("Metas nutricionais"); await d.get_by_label("Calorias (kcal)").fill("2000"); await d.get_by_role("button", name="Salvar").click()
            assert "Restam 1500 kcal" in await text()
            await pg.get_by_role("tab", name="Histórico").click()
            await expect(pg.get_by_text("Dias registrados", exact=True)).to_be_visible()
        await step("Refeições, macros, metas nutricionais e histórico", t_food)

        # ---------- Treinos / Dieta / Perfil ----------
        async def t_workout():
            await nav("Treinos")
            await pg.get_by_role("button", name="Novo treino", exact=True).click()
            d = dlg("Novo treino")
            await d.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_text("Dê um nome ao treino")).to_be_visible()
            await d.get_by_placeholder("Ex.: Treino A - Peito/Tríceps").fill("Treino Teste")
            await d.get_by_label("Nome do exercício 1").fill("Agachamento")
            await d.get_by_label("Kg série 1 do exercício 1").fill("80")
            await d.get_by_label("Reps série 1 do exercício 1").fill("8")
            await d.get_by_role("button", name="+ Série").click()
            await d.get_by_role("button", name="Salvar").click()
            await expect(pg.get_by_role("heading", name="Treino Teste")).to_be_visible()
            assert "2 séries" in await text()
        await step("Treinos: criar ficha (validação, exercício, séries)", t_workout)

        async def t_workout_run():
            await pg.get_by_role("button", name="Iniciar Treino Teste").click()
            await expect(pg.get_by_text("Modo execução")).to_be_visible()
            k = pg.get_by_label("Kg série 1 de Agachamento"); await k.fill("85"); await k.press("Tab")
            await pg.get_by_role("checkbox", name="Concluir Agachamento").click()
            await expect(pg.get_by_role("progressbar", name="Progresso do treino")).to_have_attribute("aria-valuenow", "1")
            await pg.get_by_role("button", name="Cronômetro").click()
            t = pg.get_by_label("tempo")
            await expect(t).to_have_text(re.compile(r"00:0[1-9]"), timeout=5000)
            await pg.get_by_role("button", name="Pausar").click()
            a = await t.inner_text(); await pg.wait_for_timeout(1300)
            assert a == await t.inner_text(), "pausar deve congelar o tempo"
            await pg.get_by_role("button", name="Zerar").click()
            await expect(t).to_have_text("00:00")
            await pg.get_by_role("button", name="Fechar cronômetro").click()
            await pg.get_by_role("button", name="Finalizar treino").click()
            await expect(pg.get_by_text("Histórico", exact=True)).to_be_visible()
            assert "1/1 exercícios" in await text()
        await step("Treinos: executar, cronômetro (pausar/zerar), finalizar e histórico", t_workout_run)

        async def t_diet_tab():
            await pg.get_by_role("tab", name="Dieta").click()
            await expect(pg.get_by_text("Totais do dia")).to_be_visible()
            await pg.get_by_label("Idade", exact=True).fill("25"); await pg.get_by_label("Altura (cm)").fill("178"); await pg.get_by_label("Peso (kg)").fill("78")
            await pg.get_by_label("Nível de atividade").select_option("1.725")
            t = await text()
            assert "1773 kcal" in t and "3058 kcal" in t, "BMR/TDEE incorretos"
            await pg.get_by_role("tab", name="Treinos").click()
        await step("Dieta na aba de Treinos + gasto diário (BMR 1773 / TDEE 3058)", t_diet_tab)

        async def t_profile():
            await pg.goto(URL + "#/perfil")
            await expect(pg.get_by_role("heading", name="Perfil")).to_be_visible()
            for l in ["Gerenciar hábitos", "Alimentação", "Conquistas", "Estatísticas", "Configurações"]:
                await expect(pg.locator("main").get_by_role("link", name=re.compile(l))).to_be_visible()
            await nav("Início")
        await step("Perfil com atalhos", t_profile)

        # ---------- Conquistas / gamificação ----------
        async def t_xp():
            await nav("Conquistas"); await pg.wait_for_selector("text=no total")
            t = await text()
            m = re.search(r"(\d+) XP no total · saldo para resgates: (\d+) XP", t)
            assert m, "cabeçalho de XP; texto: " + t[t.find("Conquistas"):][:400].replace("\n"," / ")
            total = int(m.group(1))
            # hábito 10 + etapas 15+15 + meta 100 + tarefa alta 30 + tarefa baixa 10 + 1 lançamento (3, o outro foi excluído) + refeição 5
            assert total == 188, f"XP esperado 188, obtido {total}"
            assert "Nível" in t
            await expect(pg.get_by_label("Primeiro passo: conquistada")).to_be_visible()
            await expect(pg.get_by_label("Meta batida: conquistada")).to_be_visible()
        await step("XP correto (188), nível e medalhas desbloqueadas", t_xp)

        async def t_rewards():
            await pg.get_by_role("button", name="Resgatar", exact=True).first.click()
            t = await text(); assert re.search(r"saldo para resgates: 128 XP", t) and "188 XP no total" in t, "saldo/total após resgate"
            await pg.get_by_text("+ Nova").click()
            d = dlg("Nova recompensa"); await d.get_by_placeholder("Ex.: Pedir uma pizza").fill("Sorvete"); await d.get_by_label("Custo (XP)").fill("5"); await d.get_by_role("button", name="Criar").click()
            await expect(pg.get_by_text("Sorvete")).to_be_visible()
            await pg.get_by_role("button", name="Excluir Sorvete").click(); await confirm()
            await expect(pg.get_by_text("Sorvete")).to_have_count(0)
        await step("Recompensas: resgatar gasta XP, criar e excluir", t_rewards)

        # ---------- Estatísticas ----------
        async def t_stats():
            await nav("Estatísticas")
            for m in ["Diário", "Semanal", "Mensal"]:
                await pg.get_by_role("tab", name=m).click()
                await expect(pg.get_by_text("Cumprimento de hábitos")).to_be_visible()
                assert await pg.locator(".recharts-surface").count() >= 4, "gráficos"
            await expect(pg.get_by_text("Histórico geral")).to_be_visible()
        await step("Estatísticas: diário/semanal/mensal com gráficos", t_stats)

        # ---------- Persistência ----------
        async def t_persist():
            await pg.reload(); await pg.wait_for_selector("h1")
            await nav("Hábitos"); await expect(pg.get_by_text("Leitura Editada")).to_be_visible(); await expect(pg.get_by_role("checkbox", name="Desmarcar Leitura Editada")).to_be_visible()
            await nav("Finanças"); await pg.wait_for_timeout(300); tt = await text(); assert "R$ 1.000,00" in tt, "financas apos reload: " + str(re.findall(r"R\$ [\d\.,]+", tt)) + " url=" + pg.url
            p2 = await ctx.new_page(); await p2.goto(URL + "#/metas"); await p2.get_by_role("tab", name="Concluídas").click()
            await expect(p2.get_by_text("Meta Teste")).to_be_visible(); await p2.close()
        await step("Persistência após recarregar e em nova aba", t_persist)

        # ---------- Configurações ----------
        async def t_settings():
            await nav("Configurações")
            await pg.get_by_role("tab", name="Claro").click()
            assert await pg.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
            await pg.reload(); await pg.wait_for_selector("h1")
            assert await pg.evaluate("document.documentElement.getAttribute('data-theme')") == "light", "tema não persistiu"
            await pg.screenshot(path=f"{SHOTS}/settings_light.png", full_page=True)
            await nav("Início"); await pg.screenshot(path=f"{SHOTS}/dash_light.png", full_page=True); await nav("Configurações")
            await pg.get_by_role("tab", name="Escuro").click()
            assert await pg.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"
        await step("Tema claro/escuro persistente", t_settings)

        async def t_profile():
            nm = pg.get_by_label("Nome"); await nm.fill("Maria"); await nm.blur()
            await nav("Início"); await expect(pg.locator("h1").first).to_contain_text("Maria"); await nav("Configurações")
            png = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "icon-192.png")
            await pg.locator("input[type=file][accept='image/*']").set_input_files(png)
            await expect(pg.get_by_alt_text("Foto de perfil").first).to_be_visible()
        await step("Perfil: nome e foto", t_profile)

        async def t_notif():
            sw = pg.get_by_role("switch", name="Ativar lembretes"); await sw.click()
            await expect(sw).to_have_attribute("aria-checked", "true")
            await sw.click(); await expect(sw).to_have_attribute("aria-checked", "false")
        await step("Ativar/desativar notificações", t_notif)

        backup_path = os.path.join(tempfile.gettempdir(), "lifeos-e2e-backup.json")
        async def t_export():
            async with pg.expect_download() as dl: await pg.get_by_role("button", name="Exportar backup (JSON)").click()
            d = await dl.value; await d.save_as(backup_path)
            j = json.load(open(backup_path, encoding="utf-8"))
            assert j["app"] == "LIFEOS" and len(j["data"]["habits"]) >= 2 and len(j["data"]["transactions"]) == 1
            n0 = len(downloads)
            await pg.get_by_role("button", name="Exportar planilhas (CSV)").click(); await pg.wait_for_timeout(800)
            assert len(downloads) - n0 >= 4, "4 CSVs"
        await step("Exportar backup JSON e planilhas CSV", t_export)

        async def t_reset_restore():
            await pg.get_by_role("button", name="Apagar todos os dados").click(); await confirm()
            await nav("Hábitos"); await expect(pg.get_by_text("Nenhum hábito ainda")).to_be_visible()
            await nav("Configurações")
            await pg.locator("input[type=file][accept*='json']").set_input_files(backup_path); await confirm()
            await expect(pg.get_by_text("Backup restaurado")).to_be_visible()
            await nav("Hábitos"); await expect(pg.get_by_text("Leitura Editada")).to_be_visible()
        await step("Apagar tudo e restaurar backup", t_reset_restore)

        async def t_bad_backup():
            bad = os.path.join(tempfile.gettempdir(), "bad.json"); open(bad, "w").write('{"x":1}')
            await nav("Configurações")
            await pg.locator("input[type=file][accept*='json']").set_input_files(bad); await confirm()
            await expect(pg.get_by_text("Arquivo de backup inválido")).to_be_visible()
        await step("Backup inválido é rejeitado sem perder dados", t_bad_backup)

        async def t_demo():
            await pg.get_by_role("button", name="Carregar dados de exemplo").click(); await confirm()
            await nav("Início"); await pg.wait_for_timeout(1200)
            assert (await pg.locator(".recharts-surface").count()) >= 3
            await pg.screenshot(path=f"{SHOTS}/dash_after.png")
        await step("Carregar dados de exemplo", t_demo)

        # ---------- Offline ----------
        async def t_durability():
            await nav("Hábitos")
            ok = 0
            for i in range(8):
                await pg.get_by_role("button", name="Novo hábito", exact=True).click()
                d = dlg("Novo hábito"); await d.get_by_placeholder("Ex.: Ler 20 páginas").fill(f"Dur{i}"); await d.get_by_role("button", name="Salvar").click()
                await pg.get_by_text(f"Dur{i}", exact=True).wait_for()
                await pg.reload(); await pg.wait_for_selector("h1"); await nav("Hábitos")   # recarrega imediatamente após salvar
                ok += await pg.get_by_text(f"Dur{i}", exact=True).count()
            assert ok == 8, f"só {ok}/8 gravações sobreviveram ao reload imediato"
        await step("Durabilidade: 8 gravações com reload imediato", t_durability)

        async def t_offline():
            await pg.goto(URL); await pg.wait_for_selector("h1")
            await pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null || false", timeout=15000) if await pg.evaluate("!!navigator.serviceWorker.controller") is False else None
            await pg.evaluate("navigator.serviceWorker.ready.then(()=>true)")
            await pg.reload(); await pg.wait_for_selector("h1")
            assert await pg.evaluate("!!navigator.serviceWorker.controller"), "service worker não controla a página"
            await ctx.set_offline(True)
            await pg.reload(); await pg.wait_for_selector("h1", timeout=10000)
            await nav("Hábitos"); await expect(pg.locator("h1").first).to_have_text("Hábitos")
            await pg.get_by_role("button", name="Novo hábito", exact=True).click()
            await dlg("Novo hábito").get_by_placeholder("Ex.: Ler 20 páginas").fill("Criado offline"); await dlg("Novo hábito").get_by_role("button", name="Salvar").click()
            try:
                await expect(pg.get_by_text("Criado offline")).to_be_visible()
            except Exception:
                await pg.screenshot(path=f"{SHOTS}/offline_fail.png", full_page=True)
                raise AssertionError("ETAPA offline-salvar: habito nao apareceu; url=" + pg.url + " dialogs=" + str(await pg.get_by_role("dialog").count()) + " h1=" + await pg.locator("h1").first.inner_text())
            await ctx.set_offline(False)
            await pg.reload(); await pg.wait_for_selector("h1"); await nav("Hábitos")
            try:
                await expect(pg.get_by_text("Criado offline")).to_be_visible()
            except Exception:
                await pg.screenshot(path=f"{SHOTS}/offline_fail2.png", full_page=True)
                raise AssertionError("ETAPA offline-reload-online: habito sumiu; url=" + pg.url)
        await step("Funciona offline (service worker) e salva dados offline", t_offline)

        async def t_manifest():
            r = await ctx.request.get(URL + "manifest.webmanifest"); m = await r.json()
            assert m["name"] == "LIFEOS" and m["display"] == "standalone" and any(i["sizes"] == "512x512" for i in m["icons"])
            for i in m["icons"]:
                assert (await ctx.request.get(URL + i["src"])).ok, i["src"]
        await step("Manifest PWA válido com ícones acessíveis", t_manifest)
        await ctx.close()

        # ---------- Mobile / responsividade ----------
        mctx = await b.new_context(viewport={"width": 360, "height": 740}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="pt-BR", timezone_id="America/Sao_Paulo")
        m = await mctx.new_page()
        m.set_default_timeout(5000)
        m.on("console", lambda x: errors.append(f"mobile console: {x.text}") if x.type == "error" else None)
        m.on("pageerror", lambda e: errors.append(f"mobile pageerror: {e}"))
        await m.goto(URL); await m.wait_for_selector("text=Sem desculpas.")
        await m.get_by_role("button", name="Explorar com dados de exemplo").click(); await m.wait_for_selector("text=Execute o dia.")
        async def t_mobile():
            routes = ["", "habitos", "tarefas", "treinos", "perfil", "metas", "financas", "alimentacao", "conquistas", "estatisticas", "config"]
            bad = []
            for r in routes:
                await m.goto(f"{URL}#/{r}"); await m.wait_for_timeout(500)
                sw = await m.evaluate("[document.documentElement.scrollWidth, innerWidth]")
                if sw[0] > sw[1] + 1: bad.append(f"/{r}: {sw}")
                await m.screenshot(path=f"{SHOTS}/m_{r or 'home'}.png", full_page=True)
            assert not bad, "overflow horizontal: " + "; ".join(bad)
        await step("Mobile 360px: sem rolagem horizontal em todas as telas", t_mobile)
        async def t_mobile_nav():
            await m.goto(URL + "#/")
            bar = m.get_by_role("navigation", name="Navegação")
            assert await bar.get_by_role("link").count() == 6, "a barra deve ter 6 itens"
            for label in ["Hábitos", "Tarefas", "Treinos", "Finanças", "Metas", "Perfil"]:
                await expect(bar.get_by_role("link", name=label, exact=True)).to_be_visible()
            await bar.get_by_role("link", name="Finanças").click()
            await expect(m.locator("h1").first).to_have_text("Finanças")
            await bar.get_by_role("link", name="Tarefas").click()
            await expect(m.locator("h1").first).to_have_text("Tarefas")
            await bar.get_by_role("link", name="Perfil").click()
            await m.locator("main").get_by_role("link", name=re.compile("Configurações")).click()
            await expect(m.locator("h1").first).to_have_text("Configurações")
        await step("Mobile: barra inferior de 6 itens, Perfil e Configurações", t_mobile_nav)
        async def t_mobile_sheet():
            await m.goto(URL + "#/habitos"); await m.get_by_role("button", name="Novo hábito", exact=True).click()
            d = m.get_by_role("dialog", name="Novo hábito"); box = await d.bounding_box()
            assert box["width"] <= 360 and box["y"] >= 0 and box["y"] + box["height"] <= 741, f"sheet fora da tela {box}"
            await m.screenshot(path=f"{SHOTS}/m_sheet.png")
        await step("Mobile: formulário (bottom sheet) cabe na tela", t_mobile_sheet)
        await mctx.close(); await b.close()

    ok = sum(1 for r in results if r[1])
    for n, s, e in results: print(("PASS " if s else "FAIL ") + n + ("" if s else f"\n      -> {e}"))
    print(f"\n{ok}/{len(results)} passaram")
    real = [e for e in errors if "accounts.google" not in e and "ERR_INTERNET_DISCONNECTED" not in e and "Failed to load resource" not in e]
    print("erros de console/página:", real if real else "nenhum")
    sys.exit(0 if ok == len(results) else 1)
asyncio.run(main())
