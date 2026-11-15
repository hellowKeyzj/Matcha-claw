import { describe, expect, it } from 'vitest';
import { buildAppPluginPackage, readAppPluginPackage, validateAppPluginManifest } from '../../electron/main/app-plugins/package';
import type { AppPluginManifest } from '../../sdk/app-plugins/src/manifest';

const kinds = ['readers', 'connectors', 'applications', 'tools'] as const;
const plugin = {
  schemaVersion: 1,
  apiVersion: 1,
  id: 'example.workbench',
  name: 'Workbench',
  version: '1.0.0',
  main: 'main.cjs',
} as const;

function createManifest(overflow?: typeof kinds[number]) {
  const indexes = (kind: typeof kinds[number]) => Array.from({ length: kind === overflow ? 257 : 256 }, (_, index) => index + 1);
  return {
    ...plugin,
    contributes: {
      readers: indexes('readers').map((index) => ({
        id: `reader-${index}`, name: `Report reader ${index}`, entry: `readers/${index}.html`,
        extensions: [`.report${index}`], mimeTypes: ['text/plain'], contentType: 'text', source: 'text',
      })),
      connectors: indexes('connectors').map((index) => ({
        id: `connector-${index}`, displayName: `Reporting service ${index}`, kind: 'mcp-http',
        defaultUrl: `https://example.com/reports/${index}/mcp`, defaultTransport: 'streamable-http',
      })),
      applications: indexes('applications').map((index) => ({
        id: `page-${index}`, name: `Report dashboard ${index}`, entry: `pages/${index}.html`,
        placement: 'page', scope: 'workspace', icon: { paths: ['M4 4h16v16H4z'] },
      })),
      tools: indexes('tools').map((index) => ({
        name: `report-${index}`, description: `List the daily video metrics for report ${index}.`,
        inputSchema: {
          type: 'object',
          description: 'Dates use the publishing timezone configured for the selected account. '.repeat(64),
          properties: {
            accountId: { type: 'string', description: 'The account whose metrics are requested.' },
            from: { type: 'string', format: 'date' },
            to: { type: 'string', format: 'date' },
            limit: { type: 'integer', minimum: 1, maximum: 100 },
          },
          required: ['accountId', 'from', 'to'],
          additionalProperties: false,
        },
      })),
    },
  } satisfies AppPluginManifest;
}

async function roundTrip(manifest: AppPluginManifest, files: Record<string, string> = {}) {
  const built = await buildAppPluginPackage({ manifest, files: { ...files, [plugin.main]: 'exports.activate = () => {};' } });
  return readAppPluginPackage(built.bytes, built.digest);
}

describe('app plugin package contribution limits', () => {
  it('round-trips a manifest over 1 MiB with 256 contributions of each kind', async () => {
    const manifest = createManifest();
    const { readers, applications } = manifest.contributes;
    const files = Object.fromEntries([...readers, ...applications].map(({ entry }) => [entry, '<!doctype html><title>Report</title>']));
    expect(Buffer.byteLength(JSON.stringify(manifest))).toBeGreaterThan(1024 * 1024);
    const unpacked = await roundTrip(manifest, files);

    expect(unpacked.manifest).toEqual(manifest);
    expect(unpacked.files.size).toBe(514);
  });

  it('round-trips tool schemas and metadata that each exceed 16 KiB', async () => {
    const documentation = 'Report rows use the selected account timezone. '.repeat(400);
    const manifest = {
      ...plugin,
      contributes: {
        tools: [{
          name: 'daily-report', description: 'Read the daily video metrics.',
          inputSchema: { type: 'object', description: documentation },
          outputSchema: { type: 'object', description: documentation },
          _meta: { documentation },
        }],
      },
    } satisfies AppPluginManifest;

    expect((await roundTrip(manifest)).manifest).toEqual(manifest);
  });

  it.each(kinds)('rejects 257 %s', (kind) => {
    expect(() => validateAppPluginManifest(createManifest(kind))).toThrow(`At most 256 ${kind} are supported.`);
  });
});
