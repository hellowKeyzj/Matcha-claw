import type { UseElectron } from './use-electron.ability.js';

const digest = /\b(?:const|let)\s+([\w$]+)\s*=\s*await\s+[\w$]+\(\s*['"]shell:openPath['"]\s*,\s*([\w$]+)\s*\)\s*;\s*(?=if\s*\(\s*typeof\b)/g;

export async function observeWorkspaceOpenPath(electron: UseElectron, expectedPath: string, action: () => Promise<void>, accept: (receipt: {
  matchedPath: boolean; result: string; observedAt: number;
}) => void): Promise<void> {
  const browser = await electron.connectBrowser();
  const pages = browser.contexts().flatMap(context => context.pages()).filter(page => !page.isClosed() && page.url() === electron.page.url());
  if (pages.length !== 1) throw new Error('System open needs the unique owned Renderer');
  const client = await pages[0].context().newCDPSession(pages[0]);
  const scripts: { scriptId: string; url: string }[] = [];
  client.on('Debugger.scriptParsed', script => { scripts.push(script); });
  const errors: unknown[] = [];
  let pausedWork = Promise.resolve();
  let hits = 0;
  let breakpoint: string | undefined;
  try {
    await client.send('Debugger.enable');
    const sites = [];
    for (const script of scripts.filter(script => /\/main-app-[^/]+\.js$/.test(script.url))) {
      const { scriptSource } = await client.send('Debugger.getScriptSource', { scriptId: script.scriptId });
      for (const match of scriptSource.matchAll(digest)) {
        const lines = scriptSource.slice(0, match.index + match[0].length).split('\n');
        sites.push({ location: { scriptId: script.scriptId, lineNumber: lines.length - 1, columnNumber: lines.at(-1)!.length }, result: match[1], path: match[2] });
      }
    }
    if (sites.length !== 1) throw new Error('The loaded file action has no unique observable shell reply');
    const [site] = sites;
    const installed = await client.send('Debugger.setBreakpoint', { location: site.location });
    breakpoint = installed.breakpointId;
    client.on('Debugger.paused', event => {
      pausedWork = pausedWork.then(async () => {
        try {
          if (!event.hitBreakpoints?.includes(installed.breakpointId)) throw new Error('Unexpected debugger pause during the owned file action');
          hits++;
          const expected = expectedPath.replaceAll('\\', '/').toLowerCase();
          const observed = await client.send('Debugger.evaluateOnCallFrame', {
            callFrameId: event.callFrames[0].callFrameId,
            expression: `[typeof ${site.path} === 'string' && ${site.path}.split(String.fromCharCode(92)).join('/').toLowerCase() === ${JSON.stringify(expected)}, ${site.result}]`,
            returnByValue: true, silent: true,
          });
          const values: unknown = observed.result.value;
          if (observed.exceptionDetails || !Array.isArray(values) || typeof values[0] !== 'boolean' || typeof values[1] !== 'string') {
            throw new Error('The original shell reply could not be read as a string');
          }
          accept({ matchedPath: values[0], result: values[1], observedAt: Date.now() });
        } catch (error) { errors.push(error); }
        finally {
          try { await client.send('Debugger.resume'); } catch (error) { errors.push(error); }
        }
      });
    });
    await action();
  } catch (error) { errors.push(error); }
  finally {
    await pausedWork;
    if (breakpoint) {
      try { await client.send('Debugger.removeBreakpoint', { breakpointId: breakpoint }); } catch (error) { errors.push(error); }
    }
    try { await client.send('Debugger.disable'); } catch (error) { errors.push(error); }
    try { await client.detach(); } catch (error) { errors.push(error); }
  }
  if (hits !== 1) errors.push(new Error('The real system-open action did not produce exactly one observed shell reply'));
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, 'System-open observation and debugger cleanup failures are retained');
}
