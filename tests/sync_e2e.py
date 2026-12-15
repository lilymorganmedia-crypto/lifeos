"""E2E da sincronização: DOIS aparelhos (contextos isolados, cada um com seu IndexedDB) rodando o app real,
ligados por um servidor simulado em Python. Uso: python3 tests/sync_e2e.py [URL]"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173/"
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
results, errors = [], []
srv = {"docs": {}, "n": 0, "offline": set()}

BACKEND_JS = """
window.__lifeosSync.startWithBackend({
  push: (docs) => window.srvPush(docs),
  listen: (cursor, onDocs, onErr) => {
    let stop = false, cur = cursor;
    (async () => { while (!stop) {
      try { const r = await window.srvPull(cur); if (r.docs.length) { cur = r.cursor; onDocs(r.docs, r.cursor); } }
      catch (e) { onErr(e); }
      await new Promise((r) => setTimeout(r, 150));
    } })();
    return () => { stop = true; };
  }
}, "u1");
"""
CFG = json.dumps({"firebase": {"apiKey": "x", "projectId": "p"}, "email": "a@b.c"})

async def step(name, fn):
    try: await fn(); results.append((name, True, ""))
    except Exception as e: results.append((name, False, " | ".join(l.strip() for l in str(e).strip().splitlines()[:6])[:500]))

async def mk_page(ctx, label):
    async def push(docs):
        if label in srv["offline"]: raise Exception("network unavailable")
        for d in docs:
            srv["n"] += 1; srv["docs"][d["key"]] = {**d, "st": srv["n"]}
    async def pull(cur):
        if label in srv["offline"]: raise Exception("network unavailable")
        ds = [d for d in srv["docs"].values() if d["st"] > cur]
        return {"docs": ds, "cursor": max([d["st"] for d in ds], default=cur)}
    pg = await ctx.new_page(); pg.set_default_timeout(8000)
    await pg.expose_function("srvPush", push); await pg.expose_function("srvPull", pull)
    pg.on("console", lambda m: errors.append(f"{label} console: {m.text}") if m.type == "error" and "ERR_" not in m.text and "firebase" not in m.text.lower() else None)
    pg.on("pageerror", lambda e: errors.append(f"{label} pageerror: {e}"))
    return pg

async def boot(pg):
    await pg.goto(URL); await pg.evaluate(f"localStorage.setItem('lifeos-sync-config', {json.dumps(CFG)})")
    await pg.reload()
    await pg.wait_for_function("window.__lifeosSync", timeout=10000)
    await pg.evaluate(BACKEND_JS)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME if os.path.exists(CHROME) else None, args=["--no-sandbox"])
        mk = lambda: b.new_context(viewport={"width": 1280, "height": 820}, locale="pt-BR", timezone_id="America/Sao_Paulo")
        ca, cb = await mk(), await mk()
        A, B = await mk_page(ca, "A"), await mk_page(cb, "B")
        nav = lambda pg, l: pg.get_by_role("navigation", name="Principal").get_by_role("link", name=l).click()

        async def t_onboard_sync():
            await A.goto(URL); await A.get_by_placeholder("Seu nome").fill("Rafael"); await A.get_by_role("button", name="Começar do zero").click()
            await A.wait_for_selector("text=Execute o dia.")
            await boot(A)
            await B.goto(URL); await B.wait_for_selector("text=Sem desculpas.")  # aparelho novo: onboarding
            await boot(B)
            await B.wait_for_selector("text=Execute o dia.")  # onboarding some: dados chegaram
            assert "RAFAEL" in (await B.inner_text("header")).upper() or "Rafael" in await B.inner_text("body")
        await step("Aparelho novo recebe perfil/onboarding do outro", t_onboard_sync)

        async def t_habit_a_to_b():
            await nav(A, "Hábitos"); await A.get_by_role("button", name="Novo hábito", exact=True).click()
            d = A.get_by_role("dialog", name="Novo hábito"); await d.get_by_placeholder("Ex.: Ler 20 páginas").fill("Beber água")
            await d.get_by_role("button", name="Salvar").click()
            await nav(B, "Hábitos"); await expect(B.get_by_text("Beber água")).to_be_visible()
        await step("Hábito criado no A aparece no B sem recarregar", t_habit_a_to_b)

        async def t_toggle_b_to_a():
            await B.get_by_role("checkbox", name="Concluir Beber água").first.click()
            await nav(A, "Início"); await A.wait_for_selector("text=HOJE: 1/1 HÁBITOS")
        await step("Marcar hábito no B atualiza o A (e XP)", t_toggle_b_to_a)

        async def t_theme():
            await nav(B, "Configurações"); await B.get_by_role("tab", name="Claro").click()
            await A.wait_for_function("document.documentElement.getAttribute('data-theme')==='light'")
        await step("Configuração (tema) alterada no B reflete no A", t_theme)

        async def t_offline():
            srv["offline"].add("B")
            await nav(B, "Tarefas"); await B.get_by_role("button", name="Nova", exact=True).click()
            d = B.get_by_role("dialog", name="Nova tarefa"); await d.get_by_placeholder("O que precisa ser feito?").fill("Tarefa feita offline"); await d.get_by_role("button", name="Salvar").click()
            await nav(A, "Tarefas"); await A.get_by_role("button", name="Nova", exact=True).click()
            d = A.get_by_role("dialog", name="Nova tarefa"); await d.get_by_placeholder("O que precisa ser feito?").fill("Tarefa do A"); await d.get_by_role("button", name="Salvar").click()
            await expect(B.get_by_text("Tarefa do A")).to_have_count(0)
            srv["offline"].discard("B")
            await B.evaluate("window.dispatchEvent(new Event('online'))")
            await expect(B.get_by_text("Tarefa do A")).to_be_visible(timeout=15000)
            await expect(A.get_by_text("Tarefa feita offline")).to_be_visible(timeout=15000)
        await step("Offline: alterações dos dois lados se encontram ao voltar a rede", t_offline)

        async def t_closed():
            await A.close()
            await nav(B, "Tarefas"); await B.get_by_role("button", name="Nova", exact=True).click()
            d = B.get_by_role("dialog", name="Nova tarefa"); await d.get_by_placeholder("O que precisa ser feito?").fill("Feita com A fechado"); await d.get_by_role("button", name="Salvar").click()
            for _ in range(40):
                if any(k.startswith("tasks/") and "Feita com A fechado" in (v["d"] or "") for k, v in srv["docs"].items()): break
                await asyncio.sleep(0.25)
            A2 = await mk_page(ca, "A"); await boot(A2)
            await nav(A2, "Tarefas")
            try: await expect(A2.get_by_text("Feita com A fechado")).to_be_visible(timeout=15000)
            except AssertionError:
                print("DIAG srv tasks:", [(k, v["dev"], v["ts"]) for k, v in srv["docs"].items() if k.startswith("tasks/")])
                print("DIAG A2 meta:", await A2.evaluate("(()=>{const m=JSON.parse(localStorage.getItem('lifeos-sync-meta'));return {cursor:m.cursor,tasks:Object.entries(m.recs).filter(([k])=>k.startsWith('tasks/')).map(([k,r])=>[k,r.ts,r.del,r.dirty])}})()"), "srv n", srv["n"])
                raise
            await expect(A2.get_by_text("Tarefa feita offline")).to_be_visible()
            globals()["A"] = A2
        await step("Fechar e reabrir o app: continua sincronizado", t_closed)

        async def t_delete():
            a = globals()["A"]
            await nav(B, "Hábitos")
            await B.get_by_text("Beber água").first.click()
            d = B.get_by_role("dialog"); await d.get_by_role("button", name="Excluir").click()
            c = B.get_by_role("dialog", name="Confirmar"); await c.locator("button:not([aria-label='Fechar'])").last.click()
            await nav(a, "Hábitos"); await expect(a.get_by_text("Beber água")).to_have_count(0, timeout=15000)
        await step("Exclusão no B some do A", t_delete)

        async def t_same():
            a = globals()["A"]
            for _ in range(40):
                keys = [k for k in srv["docs"] if k.startswith("habitLogs/")]
                if keys and all(srv["docs"][k]["del"] for k in keys): break
                await asyncio.sleep(0.25)
            assert keys and all(srv["docs"][k]["del"] for k in keys), keys  # log do hábito removido virou lápide
        await step("Dados removidos viram lápides no servidor", t_same)

        await b.close()
    ok = sum(1 for r in results if r[1])
    for n, o, m in results: print(("PASS " if o else "FAIL ") + n + ("" if o else f"\n   -> {m}"))
    print(f"\n{ok}/{len(results)} passaram"); print("erros de console/página:", errors or "nenhum")
    sys.exit(0 if ok == len(results) and not errors else 1)
asyncio.run(main())
