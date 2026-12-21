(() => {
  "use strict";
  if (window.top !== window) return;          // só na página principal
  if (window.__jmsResetLoteAtivo) return;     // evita injetar duas vezes
  window.__jmsResetLoteAtivo = true;

  // ===================== CONFIG =====================
  const CFG = {
    TEXTO_CONSULTA: "Consultar",
    TEXTO_LIMPAR: "Limpar",
    TEXTO_BTN_JMS: "Sistema JMS",
    TEXTO_BTN_CORREIO: "APP / PDA",
    TEXTO_SENHA_GERADA: "Senha gerada",
    TEXTO_CONFIRMAR: "Confirmar",
    // rótulo do filtro; o campo é o primeiro <input> depois dele
    TEXTO_ROTULO_MATRICULA: "Número de usuário :",
    // ícones dentro da linha: o último visível é o cadeado
    SELETOR_ICONES_LINHA: "i, svg, span, img, button, a",
    TIMEOUT_MS: 15000,
    ESPERA_CONSULTA_MS: 1200,   // tempo para a tabela atualizar depois de consultar
    PAUSA_RESET_MS: 2000,       // espera depois de cada reset
    PAUSA_PESSOA_MS: 2000,      // espera entre uma matrícula e outra
    PAUSA_ACAO_PADRAO_MS: 800,  // pausa entre cada clique/digitação
  };
  // ==================================================

  let cancelar = false;
  let rodando = false;
  let pausaAcao = CFG.PAUSA_ACAO_PADRAO_MS;

  // ---------- utilidades ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const acao = () => sleep(pausaAcao);
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim();

  function visivel(el) {
    if (!el || !el.isConnected) return false;
    const rects = el.getClientRects();
    if (!rects.length) return false;
    const r = rects[0];
    if (r.width === 0 && r.height === 0) return false;
    const st = getComputedStyle(el);
    return st.visibility !== "hidden" && st.display !== "none";
  }

  async function esperar(fn, descricao, timeout = CFG.TIMEOUT_MS) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      if (cancelar) throw new Error("Cancelado");
      let v = null;
      try { v = fn(); } catch (e) { v = null; }
      if (v) return v;
      await sleep(150);
    }
    throw new Error("Tempo esgotado: " + descricao);
  }

  function clicar(el) {
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    host.style.pointerEvents = "none";        // o painel da extensão não pode interceptar o clique
    const topo = document.elementFromPoint(x, y);
    host.style.pointerEvents = "";
    const alvo = topo || el;                  // o que um clique de mouse atingiria naquele ponto
    const pos = { bubbles: true, cancelable: true, composed: true, view: window,
                  clientX: x, clientY: y, screenX: x, screenY: y, button: 0 };
    const ptr = { ...pos, pointerId: 1, pointerType: "mouse", isPrimary: true };
    const P = window.PointerEvent || MouseEvent;
    const seq = [
      ["pointerover", P, ptr, 0], ["mouseover", MouseEvent, pos, 0],
      ["pointermove", P, ptr, 0], ["mousemove", MouseEvent, pos, 0],
      ["pointerdown", P, ptr, 1], ["mousedown", MouseEvent, pos, 1],
      ["pointerup", P, ptr, 0],   ["mouseup", MouseEvent, pos, 0],
      ["click", MouseEvent, pos, 0],
    ];
    for (const [tipo, Ev, base, botoes] of seq) {
      alvo.dispatchEvent(new Ev(tipo, { ...base, buttons: botoes }));
    }
    return alvo;
  }

  function descrever(el) {
    if (!el) return "nenhum";
    const cls = ((el.getAttribute && el.getAttribute("class")) || "").trim().split(/\s+/).filter(Boolean).slice(0, 2);
    const r = el.getBoundingClientRect();
    return `${el.tagName.toLowerCase()}${cls.length ? "." + cls.join(".") : ""} @${Math.round(r.left + r.width / 2)},${Math.round(r.top + r.height / 2)}`;
  }

  function digitar(input, valor) {
    input.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, valor);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function apertarEnter(input) {
    const o = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true };
    input.dispatchEvent(new KeyboardEvent("keydown", o));
    input.dispatchEvent(new KeyboardEvent("keypress", o));
    input.dispatchEvent(new KeyboardEvent("keyup", o));
  }

  // elementos visíveis cujo texto é exatamente "texto"
  function porTexto(texto) {
    const alvo = norm(texto);
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const achados = [];
    let n;
    while ((n = w.nextNode())) {
      if (norm(n.nodeValue) === alvo) {
        const el = n.parentElement;
        if (el && visivel(el)) achados.push(el);
      }
    }
    return achados;
  }
  const primeiro = (lista) => lista[0] || null;
  const ultimo = (lista) => lista[lista.length - 1] || null;

  // ---------- passos da página ----------
  function campoMatricula() {
    const rotulos = document.evaluate(
      `//*[contains(normalize-space(text()),'${CFG.TEXTO_ROTULO_MATRICULA}')]`,
      document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null
    );
    for (let i = 0; i < rotulos.snapshotLength; i++) {
      const rot = rotulos.snapshotItem(i);
      if (!visivel(rot)) continue;
      const campo = document.evaluate(
        "following::input[1]", rot, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null
      ).singleNodeValue;
      if (campo && visivel(campo)) return campo;
    }
    return null;
  }

  function linhaDaMatricula(mat) {
    for (const tr of document.querySelectorAll("tr")) {
      if (!visivel(tr)) continue;
      for (const td of tr.querySelectorAll("td")) {
        if (norm(td.textContent).toUpperCase() === mat.toUpperCase()) return tr;
      }
    }
    return null;
  }

  // Nome do usuário = célula logo à direita da célula da matrícula
  function nomeDaLinha(tr, mat) {
    const tds = [...tr.querySelectorAll("td")];
    for (let i = 0; i < tds.length; i++) {
      if (norm(tds[i].textContent).toUpperCase() === mat.toUpperCase()) {
        const prox = tds[i + 1];
        return prox ? norm(prox.textContent) : null;
      }
    }
    return null;
  }

  // Cadeado = último ícone (sem texto) na linha da matrícula, dentro da área da tabela.
  // Só vale elemento que realmente está na tela (não coberto/cortado), assim ignora a
  // coluna "Operacao" da tabela principal que fica escondida atrás da coluna fixa.
  function acessivel(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.width > 60 || r.height > 60) return false;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    host.style.pointerEvents = "none";
    const topo = document.elementFromPoint(x, y);
    host.style.pointerEvents = "";
    return !!topo && (topo === el || el.contains(topo) || topo.contains(el));
  }

  function acharCadeado(tr) {
    tr.scrollIntoView({ block: "center", inline: "nearest" });   // garante que a linha está na tela
    const rTr = tr.getBoundingClientRect();
    const area = tr.closest(".el-table") || tr.closest("table")?.parentElement || document;
    const buscar = (raiz) => [...raiz.querySelectorAll("i, svg, img, button, a, span, div")].filter((el) => {
      if (!visivel(el)) return false;
      if (norm(el.textContent) !== "") return false;          // ícone não tem texto
      const r = el.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      if (cy < rTr.top || cy > rTr.bottom) return false;
      return acessivel(el);
    });
    // 1) alvo exato: botão "Redefinir Senha" (ícone iconzhongzhimima)
    const exato = (raiz) => [...raiz.querySelectorAll('button[title="Redefinir Senha"], i.iconzhongzhimima')].filter((el) => {
      if (!visivel(el)) return false;
      const r = el.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      return cy >= rTr.top && cy <= rTr.bottom && acessivel(el);
    });
    let c = exato(area);
    if (!c.length && area !== document) c = exato(document);
    // 2) reserva: último ícone sem texto na linha
    if (!c.length) c = buscar(area);
    if (!c.length && area !== document) c = buscar(document);
    c.sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return (ra.left + ra.width / 2) - (rb.left + rb.width / 2);
    });
    return ultimo(c);
  }

  function textoPopup() {
    const l = primeiro(porTexto("Lembrete"));
    if (!l) return "nenhum popup visível";
    let el = l;
    for (let i = 0; i < 4 && el.parentElement; i++) el = el.parentElement;
    return norm(el.innerText).slice(0, 150);
  }

  async function abrirPopup(tr, mat, textoBotao) {
    const icone = acharCadeado(tr);
    if (!icone) throw new Error("Cadeado não encontrado para " + mat);
    const tentativas = [
      () => clicar(icone),
      () => { if (typeof icone.click === "function") icone.click(); else clicar(icone); return icone; },
      () => clicar(icone.parentElement || icone),
    ];
    let clicado = icone;
    for (const tentar of tentativas) {
      await acao();
      clicado = tentar() || icone;
      try {
        return await esperar(() => ultimo(porTexto(textoBotao)), `botão "${textoBotao}"`, 4000);
      } catch (e) {
        if (cancelar) throw e;
        if (primeiro(porTexto("Lembrete"))) break;   // popup abriu, mas com outro texto: não clica de novo
      }
    }
    throw new Error(
      `Popup não abriu como esperado (cadeado: ${descrever(icone)}; clique em: ${descrever(clicado)}; popup: ${textoPopup()})`
    );
  }

  function popupSenhaAberto() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeValue.includes(CFG.TEXTO_SENHA_GERADA) && visivel(n.parentElement)) return true;
    }
    return false;
  }

  function lerSenha() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.nodeValue.includes(CFG.TEXTO_SENHA_GERADA)) continue;
      if (!visivel(n.parentElement)) continue;
      let el = n.parentElement;
      for (let i = 0; i < 3 && el; i++, el = el.parentElement) {
        // corta a senha antes da palavra "Copiar" (que vem colada)
        const m = el.textContent.match(/Senha gerada\s*:\s*(\S+?)(?:Copiar|\s|$)/);
        if (m) return m[1];
      }
    }
    return null;
  }

  async function filtrar(mat) {
    await acao();
    clicar(await esperar(() => primeiro(porTexto(CFG.TEXTO_LIMPAR)), 'botão "Limpar"'));
    await acao();
    const campo = await esperar(campoMatricula, 'campo "Número de usuário"');
    clicar(campo);
    digitar(campo, mat);
    await acao();
    apertarEnter(campo);   // caso o campo transforme o texto em "tag"
    await acao();
    clicar(await esperar(
      () => primeiro(porTexto(CFG.TEXTO_CONSULTA)),
      'botão "Consultar"'
    ));
    await sleep(CFG.ESPERA_CONSULTA_MS);
    await esperar(() => linhaDaMatricula(mat), "linha da matrícula " + mat);
  }

  async function resetar(mat, textoBotao, r) {
    await filtrar(mat);                      // a tela volta com todos os usuários após Confirmar
    const tr = await esperar(() => linhaDaMatricula(mat), "linha da matrícula " + mat);
    const nome = nomeDaLinha(tr, mat);
    if (nome && !r.nome) r.nome = nome;
    const btn = await abrirPopup(tr, mat, textoBotao);
    await acao();
    // confere a matrícula uma última vez antes de resetar
    if (!tr.isConnected || !linhaDaMatricula(mat)) {
      throw new Error("A linha da matrícula " + mat + " não está mais na tela; reset não feito");
    }
    clicar(btn);

    const senha = await esperar(lerSenha, "leitura da senha gerada");
    await acao();
    clicar(await esperar(() => ultimo(porTexto(CFG.TEXTO_CONFIRMAR)), 'botão "Confirmar"'));
    await esperar(() => !popupSenhaAberto(), "fechamento do popup");
    await sleep(CFG.PAUSA_RESET_MS);
    return senha;
  }

  function fecharPopups() {
    const o = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true };
    for (const alvo of [document.activeElement, document.body, document]) {
      try { alvo && alvo.dispatchEvent(new KeyboardEvent("keydown", o)); } catch (e) {}
    }
  }

  async function processar(mat) {
    const r = { mat, nome: null, jms: null, app: null, erro: null };
    try {
      r.jms = await resetar(mat, CFG.TEXTO_BTN_JMS, r);
      r.app = await resetar(mat, CFG.TEXTO_BTN_CORREIO, r);
    } catch (e) {
      r.erro = e.message;
      fecharPopups();
    }
    return r;
  }

  function formatar(r) {
    const l = [
      `MATRÍCULA: ${r.mat}`,
      `NOME: ${r.nome ?? "—"}`,
      `SENHA JMS: ${r.jms ?? "—"}`,
      `SENHA APP / PDA: ${r.app ?? "—"}`,
    ];
    if (r.erro) l.push(`⚠ ERRO: ${r.erro} (confira manualmente; a senha pode ter sido alterada)`);
    l.push("─".repeat(40));
    return l.join("\n");
  }

  function extrairMatriculas(texto) {
    // uma matrícula por linha (pode ter letras e números); ignora linhas vazias e repetidas
    const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return [...new Set(linhas)];
  }

  // ---------- painel na página ----------
  const host = document.createElement("div");
  host.id = "jms-reset-lote-host";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
  * { box-sizing: border-box; font-family: Segoe UI, Arial, sans-serif; }
  #toggle { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; background: #d90f1f; color: #fff;
            border: 0; border-radius: 22px; padding: 10px 16px; font-size: 14px; cursor: pointer;
            box-shadow: 0 2px 10px rgba(0,0,0,.4); }
  #painel { position: fixed; left: 16px; bottom: 16px; z-index: 2147483647; width: 380px; max-height: 85vh;
            overflow: auto; background: #262626; color: #eee; border: 1px solid #555; border-radius: 10px;
            padding: 14px; box-shadow: 0 6px 24px rgba(0,0,0,.5); font-size: 13px; }
  #painel[hidden] { display: none; }
  h3 { margin: 0 0 10px; font-size: 15px; }
  label { display: block; margin: 8px 0 4px; color: #bbb; }
  textarea, input { width: 100%; background: #1a1a1a; color: #eee; border: 1px solid #555; border-radius: 6px; padding: 6px; font-size: 13px; }
  textarea { height: 110px; resize: vertical; font-family: Consolas, monospace; }
  #res { height: 170px; }
  .linha { display: flex; gap: 8px; margin-top: 10px; }
  button.b { flex: 1; border: 0; border-radius: 6px; padding: 8px; font-size: 13px; cursor: pointer; color: #fff; background: #555; }
  button.b.ok { background: #d90f1f; }
  button.b:disabled { opacity: .4; cursor: default; }
  #status { margin-top: 10px; color: #ffd27a; min-height: 18px; }
  .nota { margin-top: 8px; color: #888; font-size: 11px; }
</style>
<button id="toggle" type="button">🔑 Reset em lote</button>
<div id="painel" hidden>
  <h3>Reset em lote — JMS + PDA</h3>
  <label for="lista">Cole as matrículas (uma por linha):</label>
  <textarea id="lista" spellcheck="false"></textarea>
  <label for="pausa">Pausa entre ações (ms) — maior = mais devagar:</label>
  <input id="pausa" type="number" min="0" step="100" value="${CFG.PAUSA_ACAO_PADRAO_MS}">
  <div class="linha">
    <button class="b ok" id="iniciar" type="button">Iniciar</button>
    <button class="b" id="parar" type="button" disabled>Parar</button>
  </div>
  <div id="status"></div>
  <label for="res">Resultado:</label>
  <textarea id="res" readonly></textarea>
  <div class="linha">
    <button class="b" id="copiar" type="button">Copiar resultado</button>
    <button class="b" id="limpar" type="button">Limpar tudo</button>
  </div>
  <div class="nota">Deixe aberta a tela "Gerenciamento de usuários". As senhas ficam só nesta tela:
  não são salvas em arquivo e somem ao recarregar a página.</div>
</div>`;
  document.documentElement.appendChild(host);

  const $ = (id) => root.getElementById(id);
  const ui = {
    toggle: $("toggle"), painel: $("painel"), lista: $("lista"), pausa: $("pausa"),
    iniciar: $("iniciar"), parar: $("parar"), status: $("status"), res: $("res"),
    copiar: $("copiar"), limpar: $("limpar"),
  };
  ["keydown", "keyup", "keypress"].forEach((t) =>
    ui.painel.addEventListener(t, (e) => e.stopPropagation())
  );
  const status = (t) => { ui.status.textContent = t; };

  ui.toggle.addEventListener("click", () => { ui.painel.hidden = !ui.painel.hidden; });

  ui.iniciar.addEventListener("click", async () => {
    if (rodando) return;
    const mats = extrairMatriculas(ui.lista.value);
    if (!mats.length) { status("Nenhuma matrícula encontrada na lista."); return; }

    rodando = true; cancelar = false;
    pausaAcao = Math.max(0, parseInt(ui.pausa.value, 10) || 0);
    ui.res.value = "";
    ui.iniciar.disabled = true; ui.parar.disabled = false;

    let falhas = 0, feitas = 0;
    for (let i = 0; i < mats.length; i++) {
      if (cancelar) break;
      status(`[${i + 1}/${mats.length}] Processando ${mats[i]}...`);
      const r = await processar(mats[i]);
      ui.res.value += formatar(r) + "\n";
      ui.res.scrollTop = ui.res.scrollHeight;
      if (r.erro) falhas++; else feitas++;
      if (cancelar) break;
      await sleep(CFG.PAUSA_PESSOA_MS);
    }

    status(
      (cancelar ? "Interrompido. " : "Concluído. ") +
      `${feitas} OK, ${falhas} com erro, de ${mats.length}.`
    );
    rodando = false;
    ui.iniciar.disabled = false; ui.parar.disabled = true;
  });

  ui.parar.addEventListener("click", () => { cancelar = true; status("Parando..."); });

  ui.copiar.addEventListener("click", async () => {
    const t = ui.res.value;
    if (!t) return;
    try { await navigator.clipboard.writeText(t); }
    catch (e) { ui.res.select(); document.execCommand("copy"); }
    status("Resultado copiado.");
  });

  ui.limpar.addEventListener("click", () => {
    if (rodando) return;
    ui.lista.value = ""; ui.res.value = ""; status("");
  });

  // ---------- ativar / desativar (controlado pelo ícone da extensão) ----------
  function aplicarEstado(ativa) {
    host.style.display = ativa ? "" : "none";
    if (!ativa) {
      cancelar = true;        // interrompe qualquer reset em andamento
      ui.painel.hidden = true;
    }
  }
  host.style.display = "none";  // começa escondida até saber o estado
  chrome.storage.local.get({ ativa: false }, (d) => aplicarEstado(!!d.ativa));
  chrome.storage.onChanged.addListener((mudancas, area) => {
    if (area === "local" && mudancas.ativa) aplicarEstado(!!mudancas.ativa.newValue);
  });
})();
