// Mostra ON/OFF no ícone da extensão e desliga tudo ao abrir o navegador.
function aplicarBadge(ativa) {
  chrome.action.setBadgeText({ text: ativa ? "ON" : "OFF" });
  chrome.action.setBadgeBackgroundColor({ color: ativa ? "#16a34a" : "#6b7280" });
}

function lerEstado() {
  chrome.storage.local.get({ ativa: false }, (d) => aplicarBadge(!!d.ativa));
}

function desligar() {
  chrome.storage.local.set({ ativa: false }, () => aplicarBadge(false));
}

chrome.runtime.onInstalled.addListener(desligar);
chrome.runtime.onStartup.addListener(desligar);   // sempre começa desativada
chrome.storage.onChanged.addListener((mudancas, area) => {
  if (area === "local" && mudancas.ativa) aplicarBadge(!!mudancas.ativa.newValue);
});
lerEstado();
