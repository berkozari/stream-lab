import { spawn } from 'node:child_process';
import { isLocalDockerEndpoint } from './database-recovery-safety.mjs';

export function run(command, args, { cwd, input, capture = true } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    });
    let stdout = '';
    child.on('error', reject);
    child.stdout.on('data', (part) => {
      if (capture && stdout.length < 4096) stdout += part.toString('utf8').slice(0, 4096);
    });
    child.stderr.resume(); // Do not echo credentials or connection details on failure.
    if (input) input.pipe(child.stdin);
    else child.stdin.end();
    child.on('close', (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(`${command} exited with code ${code ?? 'unknown'} (details withheld)`));
    });
  });
}

export async function requireLocalDocker(root) {
  if (process.env.DOCKER_HOST && !isLocalDockerEndpoint(process.env.DOCKER_HOST)) {
    throw new Error('Remote Docker hosts are not permitted');
  }
  const endpoint = await run(
    'docker',
    ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
    { cwd: root },
  );
  if (!isLocalDockerEndpoint(endpoint))
    throw new Error('Only local Unix/npipe Docker contexts are permitted');
}
