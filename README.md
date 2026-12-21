# 🤖 JMS Reset em Lote — Automação RPA para Redefinição de Senhas

![Manifest V3](https://img.shields.io/badge/Chrome%20%2F%20Edge-Manifest%20V3-blue?style=flat-square)
![Categoria](https://img.shields.io/badge/Categoria-RPA%20%2F%20Automa%C3%A7%C3%A3o%20Web-red?style=flat-square)
![Versão](https://img.shields.io/badge/Vers%C3%A3o-1.1.3-green?style=flat-square)

Extensão de navegador (**Microsoft Edge / Google Chrome**) desenvolvida como solução de **RPA (*Robotic Process Automation*)** para automatizar, em lote, o processo repetitivo de redefinição de senhas de usuários no portal **JMS** (`https://jmsbr.jtjms-br.com/*`), contemplando tanto o acesso ao **Sistema JMS** quanto ao **Correio APP / PDA**.

---

## 🎯 Problema e Solução RPA

Em operações com alto volume de usuários, a redefinição manual de senhas exige repetir dezenas de cliques por matrícula: limpar filtros, pesquisar o usuário, localizar a linha na tabela, abrir o modal de redefinição, resetar a senha do sistema web, copiar a senha gerada, confirmar e repetir todo o fluxo para o aplicativo/PDA.

Esta extensão atua como um **robô RPA embarcado diretamente no navegador (DOM Automation)**, executando todo o fluxo de ponta a ponta de forma autônoma, segura e auditável em tela, reduzindo drasticamente o tempo operacional e eliminando erros manuais.

---

## 📸 Capturas de Tela

### Painel de Automação RPA na Página do JMS
Interface flutuante injetada via **Shadow DOM** sobre a tela *Gerenciamento de usuários*, permitindo colar a lista de matrículas, ajustar a velocidade de execução, acompanhar o progresso em tempo real e copiar o relatório consolidado:

![Painel RPA de Reset em Lote](docs/images/painel-rpa.png)

### Controle de Ativação (Popup da Extensão)
Por segurança, o robô inicia **sempre desativado** ao abrir o navegador (`OFF`), exibindo o botão flutuante nas páginas do JMS apenas quando explicitamente ativado (`ON`):

![Popup de ativação da extensão](docs/images/popup-extensao.png)

---

## ⚙️ Fluxo de Execução do Robô (Pipeline RPA)

Para cada matrícula informada na lista (removendo linhas vazias e duplicadas automaticamente), o agente RPA executa a seguinte sequência:

1. **Limpeza e Pesquisa:** Clica em `Limpar`, preenche o campo `Número de usuário :`, envia `Enter` e aciona `Consultar`.
2. **Localização e Validação:** Aguarda a atualização da tabela, identifica a linha exata da matrícula e extrai o nome do usuário.
3. **Reset — Sistema JMS:** Localiza o ícone de cadeado (`button[title="Redefinir Senha"]` / `i.iconzhongzhimima`), abre o modal, clica em `Sistema JMS`, captura a senha gerada e confirma (`Confirmar`).
4. **Reset — APP / PDA:** Refaz a consulta da matrícula para garantir integridade da linha na tabela e repete o processo acionando `APP / PDA`.
5. **Consolidação em Relatório:** Formata o resultado individual (`MATRÍCULA`, `NOME`, `SENHA JMS`, `SENHA APP / PDA`) e registra eventuais alertas caso alguma etapa falhe.

