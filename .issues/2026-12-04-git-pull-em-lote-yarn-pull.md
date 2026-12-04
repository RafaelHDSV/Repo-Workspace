# Proposta: git pull em lote (`yarn pull`)

> **Card:** https://github.com/RafaelHDSV/Repo-Workspace/issues/7  
> **Worktree:** `.worktrees/Repo-Workspace-7-git-pull-em-lote-yarn-pull`  
> **Branch:** `feat/7-git-pull-em-lote-yarn-pull`

## 1. Resumo executivo

Adicionar o modo **`pull`** ao hub Repo-Workspace para rodar `git pull --ff-only` em lote nos clones irmãos selecionados, com a mesma UX de seleção do `yarn switch` (menu interativo com branch atual, `--all` ou nomes na CLI). Working tree sujo → pula; HEAD detached ou falha do git (incl. sem fast-forward) → erro naquele repo e segue o lote; resumo `ok` / `erro` / `pulado` e exit ≠ 0 se houver erro ou pulado.

## 2. Contexto e referências

- Issue: https://github.com/RafaelHDSV/Repo-Workspace/issues/7
- Espelho de UX: `yarn switch` · `scripts/lib/git.mjs` (`checkoutRepos`) · `docs/ambiente-e-operacao.md` (§ switch)
- Código: `scripts/repo-workspace.mjs`, `scripts/lib/args.mjs`, `scripts/lib/git.mjs`, `scripts/lib/select.mjs`
- Docs donos previstos: `docs/especificacao.md`, `docs/ambiente-e-operacao.md`, `docs/context.md`, `docs/regras-de-negocio.md`, `README.md`, `CHANGELOG.md`
- Fora de escopo (card): stash, fetch isolado, submodules, `--rebase`, force, mudança do `switch`, UI gráfica

## 3. Regras de negócio

1. O hub orquestra; o Git de cada clone continua soberano.
2. Descoberta: mesmas pastas com `.git` que o `switch` (`discoverGitRepos` + `ignore` do config).
3. Seleção: `resolveSelection` — menu (branch atual ao lado do nome), `--all`, nomes após `--` / posicionais; cancelar = sair sem erro de lote (`selected === null` → return).
4. Por repo selecionado:
   - pasta inexistente / sem `.git` → **erro**;
   - `git status --porcelain` não vazio → **pular** (mensagem clara);
   - HEAD detached (`currentBranchName` ≡ `(detached)` ou branch vazia) → **erro**;
   - caso contrário → `git pull --ff-only` na branch atual;
   - falha do git (divergência sem ff, sem upstream, rede, etc.) → **erro** naquele repo; seguir para o próximo.
5. Resumo final no estilo do `switch`; `exitCode = errorCount + skippedCount > 0 ? 1 : 0`.
6. **Não** faz stash, merge não-ff, rebase, force nem altera o comportamento do `switch`.
7. **Não** ativa Source Control (`open` permanece exclusivo).
8. **Qual decisão humana esta automação não substitui?** O usuário continua escolhendo quais clones atualizar e resolvendo manualmente working trees sujos, divergências e branches sem tracking — o lote só aplica `pull --ff-only` onde o estado já é seguro.

## 4. Critérios de aceitação

- [x] `yarn pull` lista/seleciona clones git e roda `git pull --ff-only` em cada um escolhido.
- [x] Funcionam menu interativo, `yarn pull -- --all` e `yarn pull -- repo1 repo2` (sem exigir branch).
- [x] Working tree sujo → repositório pulado; o lote continua.
- [x] Divergência sem fast-forward → erro naquele repo; demais seguem.
- [x] HEAD detached → erro naquele repo; demais seguem.
- [x] Help, living docs tocados e `yarn test:self` cobrem o novo modo.
- [x] Docs deixam explícito: sem stash, merge não-ff, rebase nem force.

## 5. Análise do código existente

| Peça | Papel hoje | Reuso |
|---|---|---|
| `git.mjs` → `checkoutRepos` / `runGit` / `discoverGitRepos` / `currentBranchName` | Switch em lote + helpers git | Espelhar em `pullRepos`; reusar helpers |
| `args.mjs` → `YARN_MODES` / `parseYarnModeArgs` / `printHelp` | Parse sem branch para install/dev/… | Incluir `pull` em `YARN_MODES` (não exige branch como `switch`) |
| `repo-workspace.mjs` → `runSwitch` | Descobre → seleciona → checkout | Novo `runPull` paralelo ao `runSwitch` |
| `select.mjs` → `resolveSelection` | Menu / `--all` / CLI | Reusar sem alteração |
| `tests/git.test.mjs` | Fixtures reais de git para switch | Estender (ou espelhar) para `pullRepos` |
| `tests/args.test.mjs` / `smoke.test.mjs` | Parse e help | Cobrir modo `pull` |

**Não recriar:** descoberta git, multiselect, `runGit`, política de dirty-skip do switch.

## 6. Arquitetura proposta

### Abordagens consideradas

| | Abordagem | Prós | Contras |
|---|---|---|---|
| **A (recomendada)** | `pullRepos` em `git.mjs` espelhando `checkoutRepos` + `pull` em `YARN_MODES` + `runPull` | Mínimo diff; mesmo resumo/exit; testes no padrão atual | `git.mjs` cresce um pouco |
| B | Extrair loop genérico `forEachGitRepo(action)` e migrar switch + pull | DRY futuro | Refactor do switch fora do escopo do card |
| C | Módulo novo `scripts/lib/pull.mjs` | Isolamento de arquivo | Indireção extra para ~80 linhas; diverge do padrão `checkoutRepos` |

**Recomendação: A** — fidelidade ao card e ao padrão existente; B fica como follow-up se surgir um terceiro comando git em lote.

### Fluxo

```text
yarn pull [-- --all | -- repo…]
        │
        ▼
parseArgs (mode=pull, all, cliRepos)  ← mesmo shape dos modos Yarn
        │
        ▼
discoverGitRepos(root, ignore)
        │
        ▼
resolveSelection (menu com "name  (branch)", --all, CLI)
        │ cancel → exit 0
        ▼
pullRepos({ repos, reposRoot })
  por repo: valida → dirty? skip → detached? erro → git pull --ff-only
        │
        ▼
Resumo: N ok, M erro, K pulado → exit 0|1
```

Camadas: CLI (`args`) → orquestração (`repo-workspace`) → domínio git (`git.mjs`). Sem API HTTP, DB ou UI.

## 7. Mudanças por arquivo

| Arquivo | Tipo | Descrição da mudança |
|---|---|---|
| `scripts/lib/git.mjs` | alterar | Exportar `pullRepos` (loop + resumo + exitCode) |
| `scripts/lib/args.mjs` | alterar | `pull` em `YARN_MODES` / `ALL_MODES`; mensagens de erro e `printHelp` |
| `scripts/repo-workspace.mjs` | alterar | Comentário de uso; `runPull`; `case "pull"` |
| `package.json` | alterar | Scripts `"pull"` e `"repos:pull"`; bump minor `1.6.1` → `1.7.0` (decisão 1B) |
| `tests/git.test.mjs` | alterar | Casos: ok ff-only / already up to date, dirty→pulado, detached→erro, ff impossível→erro |
| `tests/args.test.mjs` | alterar | Parse `pull` com `--all` e nomes |
| `tests/smoke.test.mjs` | alterar | Help menciona `yarn pull` |
| `docs/especificacao.md` | alterar | Linha do comando `pull` |
| `docs/ambiente-e-operacao.md` | alterar | Tabela de comandos + seção `yarn pull` (espelho do switch) |
| `docs/context.md` | alterar | Lista de comandos no objetivo / estado |
| `docs/regras-de-negocio.md` | alterar | Incluir `pull` junto de `switch` / `open` nas pastas `.git` |
| `README.md` | alterar | Mencionar `yarn pull` no pitch / uso |
| `CHANGELOG.md` | alterar | Entrada em `[Unreleased]` → Adicionado |
| `docs/historico-de-mudancas.md` | alterar | Entrada datada se a mudança for notável (novo comando) |

Tamanho estimado: médio (1 função de domínio + wiring + docs/testes).

## 8. Contratos e tipos

```ts
// parseArgs — modo pull (mesmo shape dos modos Yarn)
{ mode: 'pull', all: boolean, cliRepos: string[], reset: boolean, root: string | null, config: string | null }

// git.mjs
function pullRepos(options: {
  repos: string[];
  reposRoot?: string;
}): {
  okCount: number;
  errorCount: number;
  skippedCount: number;
  exitCode: number; // 0 se ambos error e skipped forem 0; senão 1
}
```

Comando git por repo elegível: `git -C <path> pull --ff-only`.

Mensagens (prefixo `[name]`), alinhadas ao switch:

- `pulado: working tree sujo`
- `erro: HEAD detached` (ou equivalente claro)
- `erro: falha no pull (<motivo>)`
- `ok: already up to date` quando o git reportar already up to date; senão `ok: pull --ff-only` (decisão 2B)

## 9. Impactos colaterais e dependências

- Nenhum endpoint, schema ou permissão.
- `switch` / `install` / `dev` / `test` / `setup` / `open` inalterados em comportamento.
- Consumidores: humanos e scripts que passam a usar `yarn pull`; CI do hub via `yarn test:self`.
- Requer `git` no PATH (já implícito no `switch`).
- Sem feature flag; reversão = remover o modo / reverter o PR.

## 10. Plano de execução em etapas

1. `pullRepos` + testes em `tests/git.test.mjs` (TDD no padrão do repo).
2. Wiring: `args.mjs` + `package.json` scripts + `runPull` + help.
3. Testes args/smoke.
4. Living docs + README + CHANGELOG + bump `package.json` → `1.7.0`.
5. Rodar `yarn test:self` e marcar critérios de aceitação.

## 11. Riscos, trade-offs e alternativas consideradas

| Risco / alternativa | Mitigação / por que não |
|---|---|
| `git pull` com merge padrão | Card descartou — merge commits inesperados em lote |
| `pull --rebase` | Surpresa em histórico local |
| Continuar com tree sujo | Conflito / estado inconsistente |
| Só `--all` sem menu | Pior DX; quebra paralelo com switch |
| Refactor genérico do loop git (abordagem B) | Fora do escopo; aumenta superfície de review |
| Rede lenta / muitos repos | Sequencial como switch; aceitável para lote local |

## 12. Plano de testes

| Cenário | Como |
|---|---|
| Unit/domínio | Fixture tmp: repo com remote local (bare) → pull avança e conta `ok` |
| Already up to date | Segundo pull → `ok`, exit 0 |
| Dirty | Arquivo não commitado → `skippedCount`, exit 1 |
| Detached | `git checkout --detach` → `errorCount` |
| Sem ff | Divergência local/remoto → `errorCount`; outro repo no mesmo lote ainda processado |
| Args | `parseArgs` mode pull + `--all` + nomes |
| Smoke | Help contém `yarn pull`; modo inválido inalterado |
| Manual | Na raiz DEV com clones reais: `yarn pull` menu; `yarn pull -- --all` num subset limpo |

## 13. Observabilidade e rollback

- Observabilidade: logs por repo no stdout (mesmo padrão do switch); sem métricas externas.
- Rollback: reverter o PR / branch; nenhum estado persistido pelo `pull`.
- Sem toggle.

## 14. Dúvidas em aberto

1. **Bump de versão em `package.json`?** ~~(A) só Unreleased / (B) bump 1.7.0~~ → **Decisão 1B:** bump minor `1.6.1` → `1.7.0` nesta entrega.
2. **Texto exato do `ok` quando already up to date:** ~~(A) sempre pull --ff-only / (B) distinguir~~ → **Decisão 2B:** distinguir `ok: already up to date` quando o git reportar isso; caso contrário `ok: pull --ff-only`.

Nenhuma dúvida em aberto.

## 15. Aprovação

Status: implementado
