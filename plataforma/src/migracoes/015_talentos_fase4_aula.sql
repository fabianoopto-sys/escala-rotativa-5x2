-- Academia 2.1 (homologação integrada) — somente ACRESCENTA estruturas; nenhum dado existente é alterado.
-- 1) Mundial Talentos (proposta 1.6): instrumento de preferências versionado, respostas voluntárias sem sobrescrita,
--    reflexões privadas, compartilhamento granular e revogável, PDI escolhido pelo colaborador (versões) e pedidos de esclarecimento.
--    Nada disso entra em ICP/IAP/IEM, ranking, promoção, salário ou disciplina (não há fluxo nem API para isso).
-- 2) Fase 4: matrículas com versão do curso, retomada de atividade (formativa, nunca nota), prática com rubrica 0/1/2/P/NA,
--    requisitos de certificação aprovados pela administração e propostas de certificação (proposta → conferência → emissão).
-- 3) Fase 5: estrutura nativa da "Aula Mundial" (blocos JSON validados no servidor e renderizados só como texto) e revisões opcionais.

-- ---------- 1) Mundial Talentos ----------
CREATE TABLE tal_instrumentos (
  id TEXT PRIMARY KEY, codigo TEXT NOT NULL, versao TEXT NOT NULL, titulo TEXT NOT NULL, conteudo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'aprovado', 'arquivado')),
  aprovado_por TEXT, aprovado_em TEXT, criado_em TEXT NOT NULL, UNIQUE (codigo, versao)
);
CREATE TRIGGER tal_instr_imutavel BEFORE UPDATE OF conteudo, codigo, versao ON tal_instrumentos WHEN OLD.status <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'Instrumento aprovado é imutável: crie nova versão.'); END;

-- Cada envio é uma NOVA versão; a anterior é preservada (T10). Valores: 1..5, "depende" ou "nao_responder"; item ausente = não respondido.
CREATE TABLE tal_respostas (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), instrumento_id TEXT NOT NULL REFERENCES tal_instrumentos(id),
  versao INTEGER NOT NULL, respostas TEXT NOT NULL, registrado_em TEXT NOT NULL, UNIQUE (funcionario_id, instrumento_id, versao)
);
CREATE TRIGGER tal_resp_imutavel BEFORE UPDATE ON tal_respostas BEGIN SELECT RAISE(ABORT, 'Resposta registrada é imutável: envie nova versão.'); END;

-- Reflexões opcionais: SEMPRE privadas (não há compartilhamento de reflexões). Editar = nova versão.
CREATE TABLE tal_reflexoes (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), pergunta TEXT NOT NULL,
  versao INTEGER NOT NULL, texto TEXT NOT NULL, registrado_em TEXT NOT NULL, UNIQUE (funcionario_id, pergunta, versao)
);
CREATE TRIGGER tal_refl_imutavel BEFORE UPDATE ON tal_reflexoes BEGIN SELECT RAISE(ABORT, 'Reflexão registrada é imutável: registre nova versão.'); END;

-- Compartilhamento granular: escopo "preferencias" (resumo literal da última versão) ou "pdi". Revogar uma única vez; conceder de novo = nova linha.
CREATE TABLE tal_compartilhamentos (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  escopo TEXT NOT NULL CHECK (escopo IN ('preferencias', 'pdi')), concedido_em TEXT NOT NULL, revogado_em TEXT
);
CREATE UNIQUE INDEX ux_tal_compart_ativo ON tal_compartilhamentos(funcionario_id, escopo) WHERE revogado_em IS NULL;
CREATE TRIGGER tal_compart_revogacao BEFORE UPDATE ON tal_compartilhamentos
  WHEN OLD.revogado_em IS NOT NULL OR NEW.revogado_em IS NULL OR NEW.escopo IS NOT OLD.escopo OR NEW.funcionario_id IS NOT OLD.funcionario_id OR NEW.concedido_em IS NOT OLD.concedido_em
BEGIN SELECT RAISE(ABORT, 'Compartilhamento: só é possível registrar a revogação, uma única vez.'); END;

-- PDI: objetivo escolhido pelo colaborador; cada revisão é nova versão do mesmo plano (pdi_id).
CREATE TABLE tal_pdi (
  id TEXT PRIMARY KEY, pdi_id TEXT NOT NULL, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), versao INTEGER NOT NULL,
  campos TEXT NOT NULL, situacao TEXT NOT NULL DEFAULT 'ativo' CHECK (situacao IN ('ativo', 'concluido', 'encerrado')),
  registrado_em TEXT NOT NULL, UNIQUE (pdi_id, versao)
);
CREATE TRIGGER tal_pdi_imutavel BEFORE UPDATE ON tal_pdi BEGIN SELECT RAISE(ABORT, 'Versão do PDI é imutável: registre nova versão.'); END;

-- Pedidos de esclarecimento do colaborador e comentários da liderança (só sobre PDI compartilhado). Imutáveis.
CREATE TABLE tal_mensagens (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), pdi_id TEXT,
  autor_id TEXT NOT NULL, papel TEXT NOT NULL CHECK (papel IN ('colaborador', 'lideranca')),
  tipo TEXT NOT NULL CHECK (tipo IN ('esclarecimento', 'comentario')), texto TEXT NOT NULL, criado_em TEXT NOT NULL
);
CREATE TRIGGER tal_msg_imutavel BEFORE UPDATE ON tal_mensagens BEGIN SELECT RAISE(ABORT, 'Mensagem registrada é imutável.'); END;
CREATE TRIGGER tal_msg_sem_exclusao BEFORE DELETE ON tal_mensagens BEGIN SELECT RAISE(ABORT, 'Mensagem registrada não pode ser excluída.'); END;

-- ---------- 2) Fase 4 ----------
CREATE TABLE acad_matriculas (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), curso_id TEXT NOT NULL REFERENCES acad_nos(id),
  versao_curso INTEGER NOT NULL, origem TEXT NOT NULL CHECK (origem IN ('voluntaria', 'gestao')),
  criada_por TEXT, criada_em TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'encerrada')), encerrada_em TEXT, motivo_encerramento TEXT
);
CREATE UNIQUE INDEX ux_acad_matricula_ativa ON acad_matriculas(funcionario_id, curso_id) WHERE status = 'ativa';
CREATE TRIGGER acad_matr_encerra BEFORE UPDATE ON acad_matriculas
  WHEN OLD.status <> 'ativa' OR NEW.funcionario_id IS NOT OLD.funcionario_id OR NEW.curso_id IS NOT OLD.curso_id OR NEW.versao_curso IS NOT OLD.versao_curso OR NEW.criada_em IS NOT OLD.criada_em
BEGIN SELECT RAISE(ABORT, 'Matrícula: só é possível encerrar (uma única vez).'); END;
CREATE TRIGGER acad_matr_sem_exclusao BEFORE DELETE ON acad_matriculas BEGIN SELECT RAISE(ABORT, 'Matrícula não pode ser excluída.'); END;

-- Retomada de atividade (por versão do material). Respostas formativas NUNCA viram nota certificadora.
CREATE TABLE acad_atividade_registros (
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), conteudo_id TEXT NOT NULL REFERENCES conteudos(id), versao INTEGER NOT NULL,
  etapa INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, respostas_formativas TEXT NOT NULL DEFAULT '{}',
  concluida_em TEXT, iniciado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL,
  PRIMARY KEY (funcionario_id, conteudo_id, versao)
);

-- Prática observada com rubrica: 0, 1, 2, P (pendente/sem oportunidade — não é zero) ou NA (não aplicável).
CREATE TABLE acad_praticas (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), curso_id TEXT NOT NULL REFERENCES acad_nos(id),
  avaliador_id TEXT NOT NULL, criterios TEXT NOT NULL, niveis TEXT NOT NULL DEFAULT '{}', evidencias TEXT,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'concluida')), criada_em TEXT NOT NULL, concluida_em TEXT
);
CREATE TRIGGER acad_pratica_imutavel BEFORE UPDATE ON acad_praticas WHEN OLD.status = 'concluida'
BEGIN SELECT RAISE(ABORT, 'Prática concluída é imutável.'); END;
CREATE TRIGGER acad_pratica_sem_exclusao BEFORE DELETE ON acad_praticas WHEN OLD.status = 'concluida'
BEGIN SELECT RAISE(ABORT, 'Prática concluída não pode ser excluída.'); END;

-- Requisitos de certificação por curso: versionados; só a administração aprova; aprovado é imutável.
CREATE TABLE acad_requisitos_cert (
  id TEXT PRIMARY KEY, curso_id TEXT NOT NULL REFERENCES acad_nos(id), versao INTEGER NOT NULL, requisitos TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'aprovado', 'arquivado')),
  criado_por TEXT, criado_em TEXT NOT NULL, aprovado_por TEXT, aprovado_em TEXT, UNIQUE (curso_id, versao)
);
CREATE TRIGGER acad_req_imutavel BEFORE UPDATE OF requisitos, curso_id, versao ON acad_requisitos_cert WHEN OLD.status <> 'rascunho'
BEGIN SELECT RAISE(ABORT, 'Requisitos aprovados são imutáveis: crie nova versão.'); END;

-- Proposta de certificação: proposta (gerência/administração) → conferida (administração) → emitida (administração, numeração transacional) ou recusada.
CREATE TABLE cert_propostas (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), curso_id TEXT NOT NULL REFERENCES acad_nos(id),
  requisitos_id TEXT NOT NULL REFERENCES acad_requisitos_cert(id), evidencias TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposta' CHECK (status IN ('proposta', 'conferida', 'emitida', 'recusada')),
  proposta_por TEXT NOT NULL, proposta_em TEXT NOT NULL, conferida_por TEXT, conferida_em TEXT,
  decidida_por TEXT, decidida_em TEXT, motivo TEXT, certificado_numero TEXT REFERENCES certificados(numero)
);
CREATE UNIQUE INDEX ux_cert_proposta_aberta ON cert_propostas(funcionario_id, curso_id) WHERE status IN ('proposta', 'conferida');
CREATE TRIGGER cert_prop_fluxo BEFORE UPDATE ON cert_propostas
  WHEN OLD.status IN ('emitida', 'recusada') OR NEW.evidencias IS NOT OLD.evidencias OR NEW.funcionario_id IS NOT OLD.funcionario_id
    OR NEW.curso_id IS NOT OLD.curso_id OR NEW.requisitos_id IS NOT OLD.requisitos_id OR NEW.proposta_por IS NOT OLD.proposta_por
    OR (OLD.status = 'proposta' AND NEW.status NOT IN ('conferida', 'recusada'))
    OR (OLD.status = 'conferida' AND NEW.status NOT IN ('emitida', 'recusada'))
BEGIN SELECT RAISE(ABORT, 'Proposta de certificação: transição inválida ou registro imutável.'); END;
CREATE TRIGGER cert_prop_sem_exclusao BEFORE DELETE ON cert_propostas BEGIN SELECT RAISE(ABORT, 'Proposta de certificação não pode ser excluída.'); END;

-- ---------- 3) Fase 5 ----------
-- Aula Mundial: blocos estruturados (JSON validado no servidor; sem HTML, scripts ou URLs). NULL = material tradicional.
ALTER TABLE conteudos ADD COLUMN estrutura TEXT;

-- Revisões espaçadas OPCIONAIS (1/3/7/15/30 dias), pedidas pela própria pessoa; distintas das reavaliações oficiais.
CREATE TABLE acad_revisoes (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), no_id TEXT NOT NULL REFERENCES acad_nos(id),
  dias INTEGER NOT NULL CHECK (dias IN (1, 3, 7, 15, 30)), previsto_para TEXT NOT NULL, feita_em TEXT, criada_em TEXT NOT NULL,
  UNIQUE (funcionario_id, no_id, dias)
);
