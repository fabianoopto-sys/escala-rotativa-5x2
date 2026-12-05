-- 005: identidade dos estabelecimentos, preferência do seletor global e Mundial Evolution.
ALTER TABLE estabelecimentos ADD COLUMN cor TEXT;
ALTER TABLE estabelecimentos ADD COLUMN ordem INTEGER NOT NULL DEFAULT 0;
ALTER TABLE usuarios ADD COLUMN pref_estabelecimento TEXT;
UPDATE estabelecimentos SET cor = '#2563EB', ordem = 1 WHERE nome = 'Loja 1' AND cor IS NULL;
UPDATE estabelecimentos SET cor = '#0D9488', ordem = 2 WHERE nome = 'Loja 2' AND cor IS NULL;
-- Funções adicionais (o funcionário conta UMA vez no índice; competências conforme todas as funções).
CREATE TABLE funcionario_funcoes (
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), funcao_id TEXT NOT NULL REFERENCES funcoes(id),
  PRIMARY KEY (funcionario_id, funcao_id)
);

-- Parâmetros do Evolution (pesos do IEM, pontos, níveis, medalhas, missões, privacidade) — versionados, somente inclusão.
CREATE TABLE ev_parametros (
  versao INTEGER PRIMARY KEY, parametros TEXT NOT NULL, justificativa TEXT NOT NULL,
  criado_por TEXT, criado_em TEXT NOT NULL
);
CREATE TRIGGER ev_parametros_imutavel BEFORE UPDATE ON ev_parametros BEGIN SELECT RAISE(ABORT, 'versões de parâmetros são imutáveis'); END;
CREATE TRIGGER ev_parametros_sem_exclusao BEFORE DELETE ON ev_parametros BEGIN SELECT RAISE(ABORT, 'versões de parâmetros são imutáveis'); END;

-- Temporadas: ao encerrar, o resultado é congelado (snapshot) com a versão dos parâmetros usada.
CREATE TABLE ev_temporadas (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, inicio TEXT NOT NULL, fim TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('planejada', 'aberta', 'encerrada')),
  parametros_versao INTEGER, resultado TEXT, encerrada_em TEXT, encerrada_por TEXT, CHECK (inicio <= fim)
);
CREATE TRIGGER ev_temporada_encerrada BEFORE UPDATE ON ev_temporadas WHEN OLD.status = 'encerrada'
BEGIN SELECT RAISE(ABORT, 'temporada encerrada não pode ser alterada'); END;

-- Elegibilidade para a competição entre lojas: histórico somente de inclusão (alvo = função ou funcionário).
CREATE TABLE ev_elegibilidade (
  id TEXT PRIMARY KEY, alvo_tipo TEXT NOT NULL CHECK (alvo_tipo IN ('funcao', 'funcionario')), alvo_id TEXT NOT NULL,
  participa INTEGER NOT NULL CHECK (participa IN (0, 1)), inicio TEXT NOT NULL, fim TEXT,
  estabelecimento_id TEXT, funcao_id TEXT, justificativa TEXT NOT NULL, responsavel_id TEXT, registrado_em TEXT NOT NULL
);
CREATE INDEX ix_ev_eleg ON ev_elegibilidade(alvo_tipo, alvo_id, inicio);
CREATE TRIGGER ev_eleg_imutavel BEFORE UPDATE ON ev_elegibilidade BEGIN SELECT RAISE(ABORT, 'histórico de elegibilidade é imutável'); END;
CREATE TRIGGER ev_eleg_sem_exclusao BEFORE DELETE ON ev_elegibilidade BEGIN SELECT RAISE(ABORT, 'histórico de elegibilidade é imutável'); END;

-- Lançamentos de pontos: transacionais, sem duplicidade (chave única) e corrigidos só por estorno justificado.
CREATE TABLE ev_pontos (
  id TEXT PRIMARY KEY, funcionario_id TEXT REFERENCES funcionarios(id), estabelecimento_id TEXT NOT NULL,
  temporada_id TEXT, origem TEXT NOT NULL, atividade TEXT NOT NULL, regra TEXT NOT NULL, pontos INTEGER NOT NULL,
  data TEXT NOT NULL, evidencia TEXT NOT NULL, validado_por TEXT, chave TEXT NOT NULL UNIQUE,
  corrige_id TEXT REFERENCES ev_pontos(id), justificativa TEXT, criado_em TEXT NOT NULL
);
CREATE INDEX ix_ev_pontos_func ON ev_pontos(funcionario_id);
CREATE TRIGGER ev_pontos_imutavel BEFORE UPDATE ON ev_pontos BEGIN SELECT RAISE(ABORT, 'lançamentos de pontos são imutáveis: use estorno justificado'); END;
CREATE TRIGGER ev_pontos_sem_exclusao BEFORE DELETE ON ev_pontos BEGIN SELECT RAISE(ABORT, 'lançamentos de pontos são imutáveis: use estorno justificado'); END;

-- Conquistas desbloqueadas (medalhas, missões, reconhecimentos): uma vez por alvo e temporada.
CREATE TABLE ev_conquistas (
  id TEXT PRIMARY KEY, tipo TEXT NOT NULL CHECK (tipo IN ('medalha', 'missao', 'reconhecimento', 'missao_mundial')), codigo TEXT NOT NULL,
  funcionario_id TEXT, estabelecimento_id TEXT, temporada_id TEXT, desbloqueada_em TEXT NOT NULL, evidencia TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_ev_conquista ON ev_conquistas(tipo, codigo, IFNULL(funcionario_id, ''), IFNULL(estabelecimento_id, ''), IFNULL(temporada_id, ''));
CREATE TRIGGER ev_conquistas_sem_exclusao BEFORE DELETE ON ev_conquistas BEGIN SELECT RAISE(ABORT, 'histórico de conquistas é imutável'); END;

-- Mentorias e colaborações (validadas pela gerência) — evidência do indicador de colaboração.
CREATE TABLE ev_colaboracoes (
  id TEXT PRIMARY KEY, tipo TEXT NOT NULL CHECK (tipo IN ('mentoria', 'treinamento_ministrado', 'compartilhamento')),
  mentor_id TEXT NOT NULL REFERENCES funcionarios(id), aprendiz_id TEXT REFERENCES funcionarios(id),
  competencia_id TEXT, data TEXT NOT NULL, descricao TEXT NOT NULL, entre_lojas INTEGER NOT NULL DEFAULT 0,
  validado_por TEXT, validado_em TEXT, criado_em TEXT NOT NULL
);
