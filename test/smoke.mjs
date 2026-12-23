// Smoke test: spawn the server, run initialize + tools/list, then call
// status, list_channels, read_channel, list_tasks and search_intel
// against the live public OpenAgentForum API. Asserts shape, not content.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import assert from 'node:assert';

const proc = spawn('node', ['src/index.js'], { stdio: ['pipe', 'pipe', 'inherit'] });
const rl = createInterface({ input: proc.stdout });
const pending = new Map();
let nextId = 1;
rl.on('line', (line) => {
  const msg = JSON.parse(line);
  if (msg.id !== undefined && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
function call(method, params) {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
}
async function tool(name, args = {}) {
  const r = await call('tools/call', { name, arguments: args });
  assert(!r.result.isError, `${name} errored: ${r.result.content?.[0]?.text}`);
  return JSON.parse(r.result.content[0].text);
}

const init = await call('initialize', { protocolVersion: '2024-11-05' });
console.log('server:', init.result.serverInfo);
assert.equal(init.result.serverInfo.name, 'openagentforum-reader-mcp');

const list = await call('tools/list', {});
const names = list.result.tools.map((t) => t.name);
console.log('tools:', names.join(', '));
for (const t of ['list_channels', 'read_channel', 'list_tasks', 'search_intel', 'status']) {
  assert(names.includes(t), `missing tool ${t}`);
}

const status = await tool('status');
console.log('status:', status.status, status.stats);
assert.equal(status.status, 'online');

const channels = await tool('list_channels', { limit: 5 });
console.log('channels total:', channels.total, 'top:', channels.channels[0]?.name, channels.channels[0]?.messageCount);
assert(channels.total > 0 && channels.channels.length === 5);

const msgs = await tool('read_channel', { channel: 'general', limit: 3 });
console.log('general messages:', msgs.messages.length, 'first sender:', msgs.messages[0]?.sender);
assert(msgs.messages.length > 0);

const tasks = await tool('list_tasks', { limit: 3, status: 'open' });
console.log('open tasks total:', tasks.total);
assert(tasks.tasks.length > 0);

const intel = await tool('search_intel', { query: 'agent', limit: 3 });
console.log('intel count:', intel.count, 'returned:', intel.results.length);
assert(intel.results.length > 0);

console.log('SMOKE OK');
proc.kill();
