// Aplica as migrações de supabase/migrations no banco do Supabase pelo pooler IPv4.
// Os runners do GitHub não têm IPv6, e a conexão direta do Supabase é só IPv6.
// Usa: SUPABASE_ACCESS_TOKEN, SUPABASE_DB_PASSWORD, PROJECT_REF (e opcionalmente SUPABASE_REGION).
import { spawnSync } from 'node:child_process';

const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_DB_PASSWORD: password, PROJECT_REF: ref } = process.env;
const region = process.env.SUPABASE_REGION || 'eu-central-1';
if (!token || !password || !ref) throw new Error('Faltam SUPABASE_ACCESS_TOKEN, SUPABASE_DB_PASSWORD ou PROJECT_REF.');

const encoded = encodeURIComponent(password);
// Esconde a senha nos logs também na forma codificada para URL.
if (encoded !== password) console.log(`::add-mask::${encoded}`);

async function poolerHosts() {
  try {
    const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/database/pooler`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log(`Configuração do pooler pela API: HTTP ${response.status}`);
    if (response.ok) {
      const list = await response.json();
      const primary = (Array.isArray(list) ? list : [list]).find(item => item?.db_host && (item.database_type || 'PRIMARY') === 'PRIMARY');
      if (primary) return [{ host: primary.db_host, user: primary.db_user || `postgres.${ref}`, db: primary.db_name || 'postgres' }];
    }
  } catch (error) {
    console.log(`Não foi possível ler a configuração do pooler: ${error.message}`);
  }
  // Endereços padrão do Supavisor na região do projeto.
  return ['aws-0', 'aws-1', 'aws-2'].map(prefix => ({ host: `${prefix}-${region}.pooler.supabase.com`, user: `postgres.${ref}`, db: 'postgres' }));
}

function push(url, extra = []) {
  const result = spawnSync('supabase', ['db', 'push', `--remote=${url}`, '--yes', ...extra], { stdio: 'inherit' });
  return result.status === 0;
}

const hosts = await poolerHosts();
for (const { host, user, db } of hosts) {
  // Porta 5432 do pooler = modo sessão, adequado para migrações.
  const url = `postgresql://${user}:${encoded}@${host}:5432/${db}`;
  console.log(`Tentando ${host} (modo sessão)…`);
  if (!push(url, ['--dry-run'])) continue;
  if (!push(url)) throw new Error(`As migrações falharam em ${host}.`);
  console.log('Migrações aplicadas.');
  process.exit(0);
}
throw new Error('Nenhum endereço do pooler aceitou a conexão. Confira a senha do banco e a região do projeto.');
