-- BETA 0.9 — Banco de questões com metadados pedagógicos (auditoria §4): objetivo e explicação das alternativas incorretas.
ALTER TABLE questoes ADD COLUMN objetivo TEXT;
ALTER TABLE questoes ADD COLUMN explicacoes TEXT NOT NULL DEFAULT '[]';
