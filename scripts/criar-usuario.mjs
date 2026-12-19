// Gera o INSERT de um usuário com o PIN já em hash e acrescenta em seed.sql.
// Uso: node scripts/criar-usuario.mjs <nome> <pin> [cor] [meta_semanal]
// Ex.: node scripts/criar-usuario.mjs Gustavo 482913 "#2F6FED" 4
import { appendFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';

const [nome, pin, cor = '#2F6FED', meta = '3'] = process.argv.slice(2);

if (!nome || !/^\d{4,8}$/.test(pin || '')) {
  console.error('Uso: node scripts/criar-usuario.mjs <nome> <pin de 4 a 8 dígitos> [cor] [meta_semanal]');
  process.exit(1);
}
if (!/^#[0-9a-fA-F]{6}$/.test(cor)) {
  console.error('A cor precisa estar no formato #RRGGBB (ex.: "#E0407F").');
  process.exit(1);
}

const salt = crypto.getRandomValues(new Uint8Array(16));
const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, chave, 256);

const hex = (b) => Buffer.from(b).toString('hex');
const esc = (s) => s.replace(/'/g, "''");
const sql = `INSERT INTO usuarios (nome, cor, meta_semanal, pin_hash, pin_salt) VALUES ('${esc(nome)}', '${cor}', ${parseInt(meta, 10) || 3}, '${hex(bits)}', '${hex(salt)}');\n`;

appendFileSync('seed.sql', sql, 'utf8');
console.log(`Usuário "${nome}" adicionado em seed.sql`);
