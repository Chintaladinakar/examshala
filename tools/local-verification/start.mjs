import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import fs from 'node:fs';

const dataDir = path.resolve('./data');
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'edusphere',
  password: 'edusphere',
  port: 54329,
  persistent: true,
});

const fresh = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase('edusphere');
console.log('LOCALDB READY postgresql://edusphere:edusphere@localhost:54329/edusphere');
const stop = async () => { await pg.stop(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
