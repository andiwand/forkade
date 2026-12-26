// For an admin who has forgotten the password, on the machine of the server: node server/reset.ts <name>
import { join } from 'node:path';
import { Auth } from './auth.ts';
import { Db } from './db.ts';

const db = new Db(join(process.env.FORKADE_DATA || join(import.meta.dirname, '../data'), 'forkade.db'));
const user = db.get<{ id: string; name: string }>('SELECT id, name FROM users WHERE name = ?', process.argv[2] ?? '');
if (user) console.log('For ' + user.name + ', once, for a day. Put it behind the address of the game:\n/#reset=' + new Auth(db).resetCode(user.id));
else {
  console.error('Use: node server/reset.ts <name>. There is no player "' + (process.argv[2] ?? '') + '".');
  process.exitCode = 1;
}
