-- 001: cadastro central, usuários, sessões, auditoria e configuração.
CREATE TABLE config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);

CREATE TABLE empresas (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, fundacao TEXT, municipio TEXT, criado_em TEXT NOT NULL
);
CREATE TABLE estabelecimentos (
  id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL REFERENCES empresas(id), nome TEXT NOT NULL,
  segmentos TEXT NOT NULL DEFAULT '[]', ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT NOT NULL
);
CREATE TABLE funcoes (
  id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL REFERENCES empresas(id), nome TEXT NOT NULL,
  gerencia INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1, UNIQUE(empresa_id, nome)
);
CREATE TABLE funcionarios (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL REFERENCES empresas(id),
  estabelecimento_id TEXT NOT NULL REFERENCES estabelecimentos(id),
  nome TEXT NOT NULL,
  funcao_id TEXT REFERENCES funcoes(id),
  admissao TEXT,
  experiencia_anterior_meses INTEGER NOT NULL DEFAULT 0,
  nivel_carreira TEXT NOT NULL DEFAULT '' CHECK (nivel_carreira IN ('', 'junior', 'pleno', 'senior')),
  time_almoco TEXT NOT NULL DEFAULT '' CHECK (time_almoco IN ('', '1', '2')),
  jornada_entrada TEXT, jornada_saida TEXT, jornada_intervalo_min INTEGER,
  habilitado_mentoria INTEGER NOT NULL DEFAULT 0,
  habilitado_responder_loja INTEGER NOT NULL DEFAULT 0,
  necessita_acompanhamento INTEGER NOT NULL DEFAULT 0,
  restricoes_escala TEXT NOT NULL DEFAULT '',
  preferencias_escala TEXT NOT NULL DEFAULT '',
  whatsapp_optin INTEGER NOT NULL DEFAULT 0,
  telefone TEXT,
  id_escala_5x2 TEXT,
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE INDEX ix_func_estab ON funcionarios(estabelecimento_id);

CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  login TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nome TEXT NOT NULL,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('admin', 'gerente', 'avaliador', 'funcionario')),
  funcionario_id TEXT REFERENCES funcionarios(id),
  estabelecimento_id TEXT REFERENCES estabelecimentos(id),
  ativo INTEGER NOT NULL DEFAULT 1,
  falhas INTEGER NOT NULL DEFAULT 0,
  bloqueado_ate TEXT,
  trocar_senha INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL
);

CREATE TABLE sessoes (
  token_hash TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  tipo TEXT NOT NULL DEFAULT 'web' CHECK (tipo IN ('web', 'quiosque')),
  csrf TEXT NOT NULL,
  funcionario_id TEXT,
  sessao_avaliacao_id TEXT,
  criada_em TEXT NOT NULL, expira_em TEXT NOT NULL,
  encerrada INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quando TEXT NOT NULL, usuario_id TEXT, acao TEXT NOT NULL,
  entidade TEXT, entidade_id TEXT, detalhes TEXT, ip TEXT
);
CREATE INDEX ix_aud_ent ON auditoria(entidade, entidade_id);
-- A auditoria é somente de inclusão.
CREATE TRIGGER auditoria_sem_alteracao BEFORE UPDATE ON auditoria BEGIN SELECT RAISE(ABORT, 'auditoria é imutável'); END;
CREATE TRIGGER auditoria_sem_exclusao BEFORE DELETE ON auditoria BEGIN SELECT RAISE(ABORT, 'auditoria é imutável'); END;
