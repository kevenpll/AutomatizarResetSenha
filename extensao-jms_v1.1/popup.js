const estado = document.getElementById("estado");
const btn = document.getElementById("btn");

function mostrar(ativa) {
  estado.textContent = ativa
    ? "Ativada: o botão vermelho aparece nas páginas do JMS."
    : "Desativada: nada aparece nem roda nas páginas do JMS.";
  btn.textContent = ativa ? "Desativar" : "Ativar";
  btn.className = ativa ? "desligar" : "ligar";
}

chrome.storage.local.get({ ativa: false }, (d) => mostrar(!!d.ativa));

btn.addEventListener("click", () => {
  chrome.storage.local.get({ ativa: false }, (d) => {
    const nova = !d.ativa;
    chrome.storage.local.set({ ativa: nova }, () => mostrar(nova));
  });
});
