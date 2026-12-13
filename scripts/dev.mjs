// Starts the API and the web dashboard together: `npm run dev`.
// Output is prefixed with [api] / [web]. Ctrl+C stops both; if one exits, the other is stopped too.
import { spawn } from 'node:child_process';

const apps = [
  { name: 'api', script: 'dev:api', color: '\x1b[36m' },
  { name: 'web', script: 'dev:web', color: '\x1b[35m' },
];

const children = [];
let shuttingDown = false;

function prefixLines(stream, label, out) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const line of lines) out.write(`${label} ${line}\n`);
  });
  stream.on('end', () => {
    if (buffer) out.write(`${label} ${buffer}\n`);
  });
}

function stopAll(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    if (process.platform === 'win32') {
      // npm on Windows runs through cmd.exe; kill the whole process tree.
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 500);
}

for (const app of apps) {
  const label = `${app.color}[${app.name}]\x1b[0m`;
  const child = spawn(`npm run ${app.script}`, {
    shell: true,
    // Child output is piped, so ask for color explicitly unless the user opted out.
    env: process.env.NO_COLOR ? process.env : { ...process.env, FORCE_COLOR: '1' },
  });
  prefixLines(child.stdout, label, process.stdout);
  prefixLines(child.stderr, label, process.stderr);
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`${label} exited with code ${code ?? 0}; stopping the other server.`);
      stopAll(code ?? 1);
    }
  });
  children.push(child);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
