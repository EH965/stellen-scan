// Startet die Webseite (Next.js) und den Scan-Worker (Python) gemeinsam: `npm run dev` im Projektordner.
// Der Worker arbeitet Startscans ab, sobald jemand im Dashboard auf "Stellenscan starten" klickt.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';
const venvPython = join(root, '.venv', win ? 'Scripts/python.exe' : 'bin/python');
const python = existsSync(venvPython) ? venvPython : win ? 'python' : 'python3';

const procs = [
  { name: 'web', color: 36, cmd: win ? 'npm.cmd' : 'npm', args: ['--prefix', 'web', 'run', 'dev'] },
  { name: 'scan', color: 35, cmd: python, args: ['-u', 'scan/saas.py', 'worker'] },
];

if (!existsSync(venvPython)) {
  console.log('\x1b[33m[scan] Keine .venv gefunden. Einmalig einrichten:\n' +
    '  python -m venv .venv\n  .venv\\Scripts\\pip install -r requirements.txt\n  .venv\\Scripts\\python -m playwright install chromium\x1b[0m');
}

const children = procs.map(({ name, color, cmd, args }) => {
  const child = spawn(cmd, args, { cwd: root, shell: win && cmd.endsWith('.cmd'), env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) out.write(prefix + line + '\n');
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => console.log(`${prefix}beendet (${code})`));
  return child;
});

const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
