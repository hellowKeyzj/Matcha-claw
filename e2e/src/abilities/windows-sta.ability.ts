import { execFile } from 'node:child_process';
import { join } from 'node:path';

export function runWindowsSta<T>(script: string, request: object, onReady?: (at: number) => void): Promise<T> {
  if (process.platform !== 'win32') throw new Error('Native file actions require Windows');
  return new Promise<T>((accept, reject) => {
    let readyLine = '';
    const child = execFile(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-STA', '-Command', script], { timeout: 25_000, maxBuffer: 32 * 1024, windowsHide: true }, (error, stdout) => {
        if (error) { reject(new Error(`Windows file observation failed (${error.code ?? error.signal ?? 'unknown error'})`)); return; }
        try { accept(JSON.parse(stdout.slice(readyLine.length)) as T); } catch (error) { reject(error); }
      });
    const requestLine = Buffer.from(JSON.stringify(request), 'utf8').toString('base64') + '\n';
    child.stdin?.on('error', reject);
    if (!onReady) { child.stdin?.end(requestLine); return; }
    let firstLine = '';
    child.stdout?.on('data', chunk => {
      if (firstLine.includes('\n')) return;
      firstLine += String(chunk);
      const end = firstLine.indexOf('\n');
      if (end < 0 || firstLine.slice(0, end).trimEnd() !== 'native-observer-ready') return;
      readyLine = firstLine.slice(0, end + 1);
      const at = Date.now();
      child.stdin?.end(`${at}\n`);
      onReady(at);
    });
    child.stdin?.write(requestLine);
  });
}
