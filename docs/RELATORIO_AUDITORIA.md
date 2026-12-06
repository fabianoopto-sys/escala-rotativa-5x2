# RELATÓRIO DE AUDITORIA — Plataforma Mundial BETA 0.8.0

Data: 06/12/2026. Branch local `v2.36-plataforma`. Sem push, sem merge na `main` e sem publicação. A escala oficial (2.34 na `main`, 2.36 em BETA) não foi alterada. Somente dados fictícios.

## 1. Escopo auditado

- **Comando mestre consolidado** (revisão de 06/12/2026, §1–48 e Anexo A1–A15), recebido integralmente.
- Requisitos das BETAs 0.1–0.7, conferidos na `MATRIZ_RASTREABILIDADE.md` (seção "BETA 0.8").

## 2. Resultado das baterias

| Bateria | Resultado |
|---|---|
| Node (`plataforma/testes/`, 15 arquivos) | 145/145 |
| Navegador (`testes/plataforma_e2e.py`) | 203/203, sem erros de JS |
| Auditoria de UX (`testes/plataforma_ux.py`, 12 aparelhos) | 681 verificações, 0 problemas |
| Escala (e2e, v236, check_auto, check_teams, repro_dez, sizes, beta_check) | aprovados (e2e 48/48, v236 29/29; arquivos da escala não alterados) |
| Microsoft Edge (verificação básica, 1366 e 390 px, 3 perfis) | 34/34 telas sem erro de JS nem rolagem lateral (Edge 158) |
| Carga local (`ferramentas/carga.js`) | 30 usuários: p95 300 ms; 60 usuários: p95 550 ms; 0 erros; certificados únicos |

## 3. Evidências por área crítica

- **Segurança** (`seguranca.test.js`):
  - todas as rotas varridas por perfil: anônimo, funcionário e avaliador;
  - IDOR do gerente em outra loja;
  - CSRF, sessão expirada, travessia de caminho, XSS/CSP e ausência de segredos na auditoria.
- **Backup e restauração** (`backup.test.js`):
  - cifra autenticada; adulteração do cabeçalho ou do conteúdo é recusada;
  - hashes de todos os arquivos; limites de tamanho; chave errada;
  - esquema mais novo recusado;
  - restauração com falhas simuladas na preparação, na troca e na reabertura, sempre com retorno à base anterior;
  - teste isolado em pasta temporária;
  - retenção mínima.
- **Fluxos ponta a ponta** (`fluxos.test.js`):
  - admissão → certificado e passaporte;
  - férias → conflito de disponibilidade → reagendamento;
  - transferência → permissões e lotação histórica.
- **Implantação** (`beta08.test.js`):
  - token de uso único;
  - senha de demonstração recusada na produção;
  - bases de demonstração e de produção não se misturam;
  - o reset só atinge a demonstração.
- **Matriz pedagógica** (`matriz_pedagogica.test.js`):
  - precedência e vigência;
  - imutabilidade por trigger;
  - Mundial Home não aplicável na Loja 1;
  - alteração exclusiva do administrador, com auditoria.

## 4. Problemas encontrados e corrigidos nesta etapa

| # | Problema | Correção |
|---|---|---|
| 1 | Banco de questões de atendimento: a resposta correta ficava na alternativa B em 50 de 60 questões; C e D nunca eram a correta | Ordem balanceada na carga (15/15/15/15), sem alterar textos; teste de regressão |
| 2 | A jornada padrão provisória fazia a disponibilidade pular a verificação "fora da jornada" | Verificação sempre executada |
| 3 | Rótulos das barras da jornada cortados no celular | Rótulo só em faixas com pelo menos 25% do dia |
| 4 | Produção sem forma segura de criar o primeiro administrador | Token de implantação de uso único |
| 5 | Teste de backup preso a um número fixo de esquema | Usa o esquema atual |
| 6 | "Obrigatório para sua função" ficou impreciso com regras por loja ou pessoa | "Obrigatório para você", com o selo "Regra preliminar" |
| 7 | Reset recusava a demonstração criada antes da marca de ambiente | Base sem marca é aceita só se todos os usuários forem os de demonstração; teste de recusa com usuário não demonstrativo |

## 5. Decisão sobre "1.0 RC1" (§46)

**Não declarada.** A entrega é a **BETA 0.8.0**. Atendidos: matriz atualizada; fluxos centrais, regressão e controles de segurança aprovados; backup integral e restauração isolada comprovados; migrações com backup prévio; documentação, roteiro e limitações explícitos. Faltam três critérios tecnicamente viáveis:

1. **Auditorias dedicadas §8–11** (escala, cadastro, histórico e férias): hoje cobertas só pela regressão.
2. **Navegadores (§42):** Firefox e WebKit automatizados não foram executados, porque os motores do Playwright não estão instalados. O Edge teve só verificação básica.
3. **Revisão final independente (§41)** não realizada.

Podem continuar pendentes sem impedir a RC (§46), com a operação real bloqueada: testes físicos, aprovação pedagógica, credenciais e infraestrutura externas.

## 6. Garantias verificadas

- Chaves de armazenamento da escala, `index.html` e `main` intocados.
- Nada foi aprovado automaticamente: o conteúdo preliminar nasce e permanece em rascunho. As aprovações da demonstração aparecem identificadas como tal.
- Sem ranking individual público. Sem dado não vira zero. Opcional e não aplicável não penalizam.
- Na produção, senhas de demonstração são recusadas e não há dados fictícios.
- O repositório não contém dados pessoais, credenciais, chaves ou assinaturas. `plataforma/dados/` fica fora do Git.

## 7. Commits desta etapa

`f8e01ad` jornada • `8364a44` backup • `24a0fb6` implantação • `243d41b` fluxos • `d871d74` segurança • `93c5da3` HTTPS e carga • `74f2917` matriz, conteúdo e questões • `b27dbc6` instalação • commit final de interface e documentação (ver `STATUS.md`)
