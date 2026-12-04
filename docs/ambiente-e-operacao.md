# Ambiente e operação

> **Para que serve:** layout do hub, comandos Yarn e Source Control.
> **Fonte da verdade:** scripts/repo-workspace.mjs, repos.config.json, package.json.
> **Relacionados:** [context](context.md) · [especificacao](especificacao.md)

O texto abaixo é o guia operacional completo (antes no README).

---
# repo-workspace

Hub local em Yarn para **vários repositórios Git** organizados como **pastas irmãs** no mesmo diretório: um único lugar para rodar **`yarn`**, **`yarn dev`**, **`yarn test`**, **`yarn setup`** (instalar e depois subir o dev), **`yarn switch`** (trocar de branch) e **`yarn pull`** (`git pull --ff-only` em lote), com lista interativa ou nomes na linha de comando.

https://github.com/user-attachments/assets/46325e0e-664f-4812-bc0b-c12a655f60e6

---

## Para que serve

Se você mantém vários repositórios — por exemplo `api/`, `web/` e `worker/`, cada um com o próprio `package.json` — **no mesmo nível** de pasta, costuma enfrentar isto:

- vários terminais e repetir `cd`, `yarn`, `yarn dev` e testes em cada projeto;
- perder de vista em qual pasta faltam dependências instaladas;
- misturar versões do Node entre projetos;
- trocar a mesma branch em vários clones um a um.

Este repositório é a **pasta central** (*hub*): aqui ficam a ferramenta (`package.json`, `scripts/` e `repos.config.json`). Os outros produtos continuam sendo **repositórios comuns** em subpastas. O hub **não substitui** o Git de cada um — apenas orquestra os comandos a partir da raiz do hub.

A raiz operacional **padrão** é o diretório onde estes arquivos estão. Dá para apontar outra pasta com `--root` / `REPOS_ROOT` (útil em automação ou quando o script roda fora da pasta dos clones).

---

## Regra de ouro: onde colocar

1. **A raiz do hub** é o diretório em que estão `package.json` (deste projeto), `repos.config.json` e `scripts/repo-workspace.mjs` — ou o path passado em `--root` / `REPOS_ROOT`.
2. Cada outro projeto é uma **subpasta direta** dessa raiz operacional (irmã de `scripts/` no layout clássico).
3. Para `install` / `dev` / `setup`, entram pastas com **`package.json`** na raiz **ou** só-Deno com **`deno.json`** e task **`dev`** definida. Para `test`, só pastas com `package.json`.
4. Para `switch` / `pull` / `open`, entram pastas que **tenham `.git`**.

Se você clonou este repositório só como **modelo**, copie esses arquivos para a pasta onde já estão os outros clones (por exemplo `C:\Users\...\meus-repos\` ou `~/repos/`), mantendo a mesma hierarquia.

---

## Início rápido

1. Organize seus repositórios como subpastas diretas da raiz do hub.
2. Na **raiz do hub**, instale as dependências do próprio hub com `yarn`. Na primeira vez, use um terminal **interativo** para o fluxo de `install` nos sub-repositórios.
3. Opcional: edite `repos.config.json` para ignorar pastas ou fixar a versão do Node por pasta.
4. No dia a dia: `yarn install`, `yarn dev`, `yarn test`, `yarn setup`, `yarn switch <branch>` ou `yarn pull`.

---

## Uso no dia a dia

Todos os comandos abaixo são executados na **raiz do hub**.

| Objetivo | Comando |
|----------|---------|
| Instalar dependências (`yarn`) **com menu** | `yarn install` — terminal **interativo** (TTY) |
| Instalar em **todos**, sem menu | `yarn run install -- --all` |
| Subir `yarn dev` em paralelo **com menu** | `yarn dev` |
| Rodar as suítes canônicas em paralelo **com menu** | `yarn test` |
| Instalar e depois subir `dev` (mesma seleção) | `yarn setup` |
| Ativar repos no Source Control (Cursor/VS Code) | `yarn open` |
| Trocar de branch nos clones git | `yarn switch <branch>` |
| Atualizar clones com `git pull --ff-only` | `yarn pull` |
| Nomes explícitos (qualquer modo yarn) | `yarn run install -- -- api web` ou `yarn test -- api web` |
| Switch sem menu | `yarn switch main -- core api` ou `yarn switch production -- --all` |
| Pull sem menu | `yarn pull -- core api` ou `yarn pull -- --all` |

Equivalentes: `yarn repos:install`, `yarn repos:dev`, `yarn repos:test`, `yarn repos:setup`, `yarn repos:open`, `yarn repos:pull`.

**Source Control (Cursor/VS Code):** a ativação roda **só** em `yarn open` — `install`, `dev`, `test`, `setup`, `switch` e `pull` não tocam no painel. São dois efeitos: um marker em `<repo>/.git/.repo-workspace-activate` registra o repositório na janela já aberta, e `git.scanRepositories` em `.vscode/settings.json` da raiz reconstrói a seleção a cada abertura do editor. O tool grava também `git.autoRepositoryDetection: "subFolders"` e `git.repositoryScanMaxDepth: 0`, que juntas fazem o editor registrar exatamente a lista, sem varrer todas as subpastas.

O valor `"subFolders"` é escolhido de propósito no lugar de `true`. Os dois fazem a extensão ler `git.scanRepositories`, mas `true` liga junto o caminho `openEditors`, que registra de volta qualquer repositório cujo arquivo você abrir — desfazendo a remoção que você acabou de gravar. Com `"subFolders"`, um repositório fora da lista continua fora, mesmo com arquivos dele abertos no editor.

A lista é **substituída** a cada `yarn open`: o Source Control mostra exatamente a última seleção. O multiselect abre com os repositórios ativos já marcados, então adicionar um é marcar mais um e confirmar. Repositórios adicionados aparecem na hora, porque o marker dispara o watcher da extensão Git na janela já aberta; os removidos só somem do painel depois de recarregar a janela (`Developer: Reload Window`), porque a extensão Git não desregistra repositórios em tempo de execução — ela só relê `git.scanRepositories` na abertura seguinte. Desmarcar tudo e confirmar grava a lista vazia e apaga os markers, mas o painel só esvazia de fato após o reload; `yarn run open -- --reset` faz o mesmo sem abrir o menu, para uso não interativo.

O marker é um arquivo desconhecido na raiz do `.git`: o git o ignora e ele não aparece em `git status`. Ele sobrevive ao fim do comando de propósito — apagar na mesma execução faz o watcher do editor coalescer o par create/delete e nada é registrado. A limpeza acontece no `yarn open` seguinte, para os repositórios que saíram da seleção.

Se `.vscode/settings.json` tiver JSON inválido ou o conteúdo não for um objeto, `yarn open` não grava nada — nem a lista, nem os markers —, avisa no stderr e sai com código diferente de zero; corrija o arquivo à mão antes de tentar de novo.

Repositórios em pastas ignoradas (`.tools/`, por exemplo) não entram na lista, porque `yarn open` não os descobre — e, com `"subFolders"`, também não aparecem mais por abrir um arquivo deles. Para ver um no painel, adicione-o à mão em `git.scanRepositories` e recarregue a janela. Mas entrada manual não sobrevive: qualquer nome na lista que não seja um repositório descoberto — um path absoluto, ou um repositório dentro de uma pasta ignorada — some na próxima `yarn open`, porque a lista é substituída, não mesclada.

Para conferir o que o editor registrou:

```bash
grep -o "Opened repository: c:.*" \
  "$(ls -t ~/AppData/Roaming/Cursor/logs/*/window*/exthost/vscode.git/Git.log | head -1)"
```

### Raiz e config externos (automação)

```bash
node scripts/repo-workspace.mjs setup --root /caminho/dos/clones --config /caminho/repos.config.json
# ou
REPOS_ROOT=/caminho/dos/clones yarn setup
```

- `--root` / `REPOS_ROOT`: pasta que contém as subpastas dos repositórios (não precisa ser a pasta deste tool).
- `--config`: JSON no formato de `repos.config.json` (já resolvido). Se omitido, lê `repos.config.json` na raiz operacional.

### Comportamento dos menus

- O multiselect abre com **nada** selecionado (exceto em `yarn open`, que pré-marca os repositórios ativos) — marque com Espaço; Enter confirma.
- **`yarn dev`** e **`yarn setup`** (etapa de dev): sobem `yarn dev` ou `deno task dev`; repositórios **sem** script/task `dev` são ignorados, com aviso. Se a seleção incluir Deno e `deno` não estiver no PATH, o comando falha antes do paralelo.
- **`yarn install`** / fase sequencial do setup: repos só-Deno **não** rodam `yarn` — aviso `→ <repo>: (Deno) pulando yarn install`. Seleção só-Deno conclui com exit 0.
- **`yarn test`**: mostra somente repositórios com suíte detectada e o comando não interativo que será executado (não lista só-Deno).
- **`yarn setup`**: seleciona **uma vez**, roda `yarn` só nos repos Yarn e, só após sucesso, inicia o dev em paralelo nos elegíveis.
- **`yarn switch`** / **`yarn pull`**: o menu mostra a branch atual de cada clone ao lado do nome.

### Ctrl+C durante `yarn dev` (ou fase `dev` do `setup`)

Quando a seleção foi pelo menu (não `--all` / `REPOS_SKIP_PROMPT` / nomes na CLI), o primeiro Ctrl+C enquanto os servidores `dev` rodam em paralelo **não** encerra a sessão de imediato: o CLI pergunta se você quer escolher repositórios de novo com a **mesma seleção marcada** (há uma pausa curta para o mesmo Ctrl+C não cancelar o confirm).

- **Sim** → reabre o multiselect com a última confirmação pré-marcada; dá para incluir ou tirar um repo e subir só o `dev` de novo.
- **Não** (ou Ctrl+C nesse confirm) → imprime `Encerrado.` e sai com código 0.
- No **`yarn setup`**, se o `yarn` sequencial já tinha terminado, o reselect **não** reinstala dependências — só a fase `dev`.
- A pré-marcação vale **só nesta sessão**; a próxima `yarn dev` / `yarn setup` "fria" abre o menu sem marcar nada.

### Como `yarn test` resolve cada suíte

O agregador analisa `scripts.test` de cada `package.json`:

- Vitest sem `run`: executa `yarn test --run`;
- CRA, React Scripts ou Craco: executa `yarn test --watchAll=false`;
- demais suítes canônicas, como Jest ou Vitest já configurado com `run`: executa `yarn test`.

Todos os processos recebem `CI=1`, usam a versão definida em `nodeVersionByRepo` e rodam em paralelo com prefixo por repositório. Watch, UI, coverage, integrações externas e E2E não são adicionados automaticamente, evitando processos persistentes e execuções duplicadas.

Para uma exceção, configure `testCommandByRepo`. O override tem prioridade sobre a análise automática.

### Sem prompt (CI, automação ou terminal sem TTY)

- **Todos**: `yarn run install -- --all`, ou `REPOS_SKIP_PROMPT=1 yarn install` (Unix/Git Bash). No **PowerShell**: `$env:REPOS_SKIP_PROMPT='1'; yarn install`.
- **Lista fixa**: `yarn run install -- -- nome-do-repo outro-repo`.

Sem TTY e **sem** `--all`, **sem** nomes e **sem** `REPOS_SKIP_PROMPT=1`, o `install` nos sub-repositórios **não roda** — evita travar builds após `yarn add` no hub.

### `yarn switch` — detalhes

Para cada repositório:

1. Valida pasta e `.git`
2. Working tree sujo → **pula** e segue nos demais
3. Branch local → `git switch <branch>`
4. Só `origin/<branch>` → `git switch --track origin/<branch>`
5. Caso contrário → erro nesse item

**Não** faz `fetch`, `pull`, stash nem force checkout.

Códigos de saída:

- `0` se todos tiveram sucesso
- `1` se houve erro **ou** pulo (working tree sujo conta como falha parcial)

### `yarn pull` — detalhes

Para cada repositório:

1. Valida pasta e `.git`
2. Working tree sujo → **pula** e segue nos demais
3. HEAD detached → **erro** nesse item
4. Caso contrário → `git pull --ff-only` na branch atual
5. Falha do git (inclui divergência sem fast-forward, sem upstream, etc.) → **erro** nesse item; o lote continua

**Não** faz stash, merge não-ff, rebase nem force.

Códigos de saída:

- `0` se todos tiveram sucesso
- `1` se houve erro **ou** pulo (working tree sujo conta como falha parcial)

---

## Configuração: `repos.config.json`

Arquivo **opcional** na raiz do hub. Se estiver ausente ou inválido, entram valores padrão.

| Campo | Função |
|--------|--------|
| `ignore` | Nomes de pastas na raiz do hub que **não** entram na lista. `node_modules`, `.git`, `scripts` e `tests` são sempre ignorados. |
| `nodeVersionByRepo` | Objeto **nome da pasta** → **versão do Node**. Só altera o `PATH` quando `NVM_HOME` ou `NVM_SYMLINK` apontam para o NVM e a versão está instalada. |
| `testCommandByRepo` | Objeto **nome da pasta** → **comando canônico de teste** para sobrescrever ou habilitar a detecção automática. |

Exemplo:

```json
{
  "ignore": ["arquivos-locais", "legacy"],
  "nodeVersionByRepo": {
    "api": "20.10.0",
    "web": "22.12.0"
  },
  "testCommandByRepo": {
    "legacy": "yarn test:ci"
  }
}
```

JSON estrito (sem comentários `//`).

---

## Requisitos

- [Node.js](https://nodejs.org/) 18 ou superior
- [Yarn Classic](https://classic.yarnpkg.com/) (v1) nos repositórios filhos Yarn
- [Deno](https://deno.com/) no PATH se for subir repositórios Deno (ex.: `nexus`) via `yarn dev` / `yarn setup`
- Opcional: [NVM for Windows](https://github.com/coreybutler/nvm-windows) se usar `nodeVersionByRepo`

---

## Estrutura de pastas

```text
pasta-do-hub/              ← clone deste projeto ou cópia dos essenciais
  package.json
  yarn.lock
  repos.config.json        ← opcional
  scripts/
    repo-workspace.mjs
    lib/
  tests/
  api/                     ← outro repositório
  web/                     ← outro repositório
```

O script **não** busca `package.json` de forma recursiva — só **subpastas diretas** do hub.

---

## Testes

Executar suítes dos repositórios:

```bash
yarn test
yarn test -- api web
yarn run test -- --all
```

Executar somente os testes internos do hub:

```bash
yarn test:self
```

---

## Resumo

| Situação | O que fazer |
|----------|-------------|
| Primeira vez, instalar tudo | `yarn install` (interativo) ou `yarn run install -- --all` |
| Desenvolvimento | `yarn dev` ou `yarn setup` |
| Testar vários repositórios | `yarn test` |
| Trocar branch em vários clones | `yarn switch main` |
| Atualizar vários clones (ff-only) | `yarn pull` |
| Automatizar / CI | `--all`, nomes após `--` ou `REPOS_SKIP_PROMPT=1` |
| Pasta não aparece no menu | Confira `package.json`, `deno.json`+`tasks.dev`, `.git` e o campo `ignore` |
| Node incorreto em um repositório | Defina `nodeVersionByRepo` e use NVM com a versão instalada |

## Apoie

<a href="https://www.buymeacoffee.com/vieira" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="32" width="117" style="height: 32px !important; width: 117px !important;" ></a>
