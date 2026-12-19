-- Usuários (você e a Ana). PIN guardado como hash PBKDF2.
CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  cor TEXT NOT NULL,
  meta_semanal INTEGER NOT NULL DEFAULT 3,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL
);

-- Uma marcação por pessoa por dia. data = dia local de São Paulo (YYYY-MM-DD).
CREATE TABLE checkins (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  data TEXT NOT NULL,
  tipo_treino TEXT,          -- JSON: ["Perna","Cardio"]
  nota TEXT,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (usuario_id, data)
);
CREATE INDEX idx_checkins_data ON checkins(data);

-- Trava tentativas de PIN erradas (5 em 15 min).
CREATE TABLE tentativas_login (
  id INTEGER PRIMARY KEY,
  usuario_id INTEGER NOT NULL,
  quando TEXT NOT NULL
);
CREATE INDEX idx_tentativas ON tentativas_login(usuario_id, quando);
