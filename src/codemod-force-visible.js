import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve('src');
const files = fs.readdirSync(SRC).filter(f => f.endsWith('.js'));

for (const f of files) {
  const p = path.join(SRC, f);
  let s = fs.readFileSync(p, 'utf8');

  const before = s;
  s = s.replaceAll('.setDefaultMemberPermissions(0)', '.setDefaultMemberPermissions(null)');
  s = s.replaceAll('.setDefaultMemberPermissions(0 )', '.setDefaultMemberPermissions(null)');

  if (s !== before) {
    fs.writeFileSync(p, s);
    console.log('✔ fixed', f);
  }
}
console.log('Done.');
