const fs = require('fs');
let s = fs.readFileSync('C:/Users/user/AppData/Local/Temp/check.mjs', 'utf8');
const tail = s.slice(s.indexOf('const __w'));
let d = 0, inS = null;
for (let i = 0; i < tail.length; i++) {
  const ch = tail[i];
  if (inS) { if (ch === '\\') { i++; continue; } if (ch === inS) { inS = null; } continue; }
  if (ch === '"' || ch === "'") { inS = ch; continue; }
  if (ch === '(') d++; else if (ch === ')') d--;
}
console.log('depth', d);
console.log(tail.slice(0, 4000));
