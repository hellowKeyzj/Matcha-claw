import { isAbsolute } from 'node:path'

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function absolutePath(value: unknown): value is string {
  return typeof value === 'string' && !value.includes('\0') && isAbsolute(value)
}

// Capture only the built-in target, before bootstrap snapshots or child processes.
const target = (() => {
  const raw = process.env.MATCHA_MCP_STDIO
  for (const key of Object.keys(process.env)) {
    if (key.toUpperCase() === 'MATCHA_MCP_STDIO') delete process.env[key]
  }
  if (raw === undefined) return undefined
  try {
    const value: unknown = JSON.parse(raw)
    if (
      !record(value) ||
      Object.keys(value).length !== 2 ||
      !absolutePath(value.command) ||
      !Array.isArray(value.args) ||
      value.args.length !== 3 ||
      value.args[0] !== 'mcp' ||
      value.args[1] !== '--state-dir' ||
      !absolutePath(value.args[2])
    ) {
      throw new Error('Invalid private Matcha MCP target')
    }
    return {
      command: value.command,
      args: [value.args[0], value.args[1], value.args[2]],
    }
  } catch {
    throw new Error('Invalid private Matcha MCP target')
  }
})()

export function matchaStdioEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const result = { ...env }
  for (const key of Object.keys(result)) {
    if (key.toUpperCase() === 'MATCHA_MCP_STDIO') delete result[key]
  }
  return result
}

export function isMatchaStdioTarget(
  name: string,
  command: string,
  args: readonly string[],
): boolean {
  return (
    target !== undefined &&
    name === 'matcha' &&
    command === target.command &&
    args.length === target.args.length &&
    args.every((arg, index) => arg === target.args[index])
  )
}
