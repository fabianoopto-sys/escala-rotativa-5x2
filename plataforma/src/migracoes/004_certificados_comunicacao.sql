-- 004: certificados e livro de registro, alertas, notificações e ponto (integração).
CREATE TABLE sequencias (nome TEXT PRIMARY KEY, valor INTEGER NOT NULL);
INSERT INTO sequencias (nome, valor) VALUES ('certificado', 0);

CREATE TABLE certificados (
  numero TEXT PRIMARY KEY,                      -- AM-AAAA-NNNNNN
  sequencia INTEGER NOT NULL UNIQUE,            -- global, crescente, sem reinício anual
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  nome_funcionario TEXT NOT NULL,
  titulo TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK (categoria IN ('institucional', 'atendimento', 'tecnico', 'lideranca')),
  natureza TEXT NOT NULL CHECK (natureza IN ('participacao', 'conclusao', 'competencia_tecnica', 'excelencia_profissional')),
  carga_horaria REAL NOT NULL CHECK (carga_horaria > 0),
  concluido_em TEXT NOT NULL, emitido_em TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'emitido' CHECK (status IN ('emitido', 'cancelado')),
  anterior_numero TEXT REFERENCES certificados(numero),
  aprovado_por TEXT, criado_por TEXT NOT NULL
);
CREATE TABLE certificado_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, numero TEXT NOT NULL REFERENCES certificados(numero),
  evento TEXT NOT NULL CHECK (evento IN ('emissao', 'aprovacao', 'reimpressao', 'entrega', 'renovacao', 'cancelamento', 'alteracao')),
  quando TEXT NOT NULL, usuario_id TEXT, justificativa TEXT
);
-- O número e o token nunca mudam; o livro de eventos é somente de inclusão.
CREATE TRIGGER cert_numero_imutavel BEFORE UPDATE OF numero, sequencia, token, funcionario_id ON certificados
  BEGIN SELECT RAISE(ABORT, 'número do certificado é imutável'); END;
CREATE TRIGGER cert_sem_exclusao BEFORE DELETE ON certificados BEGIN SELECT RAISE(ABORT, 'certificados não são excluídos; use cancelamento'); END;
CREATE TRIGGER cert_evento_imutavel BEFORE UPDATE ON certificado_eventos BEGIN SELECT RAISE(ABORT, 'livro de registro é imutável'); END;
CREATE TRIGGER cert_evento_sem_exclusao BEFORE DELETE ON certificado_eventos BEGIN SELECT RAISE(ABORT, 'livro de registro é imutável'); END;

CREATE TABLE alertas (
  id TEXT PRIMARY KEY, chave TEXT NOT NULL UNIQUE,
  categoria TEXT NOT NULL, cor TEXT NOT NULL CHECK (cor IN ('vermelho', 'laranja', 'azul', 'verde')),
  prioridade INTEGER NOT NULL, titulo TEXT NOT NULL, descricao TEXT NOT NULL,
  funcionario_id TEXT REFERENCES funcionarios(id), estabelecimento_id TEXT REFERENCES estabelecimentos(id),
  responsavel TEXT, sugestao TEXT,
  status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'em_andamento', 'resolvido', 'descartado')),
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE alerta_historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT, alerta_id TEXT NOT NULL REFERENCES alertas(id),
  quando TEXT NOT NULL, usuario_id TEXT, status TEXT NOT NULL, comentario TEXT
);

CREATE TABLE notificacoes (
  id TEXT PRIMARY KEY, chave TEXT NOT NULL UNIQUE,
  canal TEXT NOT NULL CHECK (canal IN ('whatsapp', 'email', 'interno')),
  funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), modelo TEXT NOT NULL, texto TEXT NOT NULL,
  agendada_para TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'enviada', 'falhou', 'cancelada', 'aguardando_janela')),
  tentativas INTEGER NOT NULL DEFAULT 0, proxima_tentativa TEXT, ultimo_erro TEXT, id_externo TEXT,
  criada_em TEXT NOT NULL, enviada_em TEXT
);

CREATE TABLE ponto_mapeamento (
  sistema TEXT NOT NULL, externo_id TEXT NOT NULL, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id),
  PRIMARY KEY (sistema, externo_id)
);
CREATE TABLE ponto_registros (
  id TEXT PRIMARY KEY, funcionario_id TEXT NOT NULL REFERENCES funcionarios(id), data TEXT NOT NULL,
  marcacoes TEXT NOT NULL DEFAULT '[]', origem TEXT NOT NULL,
  situacao TEXT NOT NULL DEFAULT 'importado' CHECK (situacao IN ('importado', 'sincronizacao_pendente', 'corrigido_na_origem', 'justificado')),
  importado_em TEXT NOT NULL, lote TEXT, UNIQUE(funcionario_id, data, origem)
);
