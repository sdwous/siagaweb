// SiagaWeb browser runtime for the Open Agentic Web MVP profile.
// Original implementation written for this project: validates a published
// agent network, runs its graph in the browser against a visitor-chosen
// OpenAI-compatible router (BYOK), dispatches registered site actions, and
// loads peer networks by URL after explicit consent. The visitor's key is
// only ever sent to their chosen router — never to a peer site.

export function validateNetwork(network, frontMan) {
  const errors = [];
  if (!network || typeof network !== "object") return ["network is not an object"];
  if (!Array.isArray(network.tools) || network.tools.length === 0) errors.push("network.tools must be a non-empty array");
  const names = new Set();
  for (const tool of network.tools || []) {
    if (!tool.name) errors.push("an agent has no name");
    if (names.has(tool.name)) errors.push(`duplicate agent name: ${tool.name}`);
    names.add(tool.name);
    if (!tool.function?.description) errors.push(`agent ${tool.name} has no function.description`);
  }
  if (frontMan && !names.has(frontMan)) errors.push(`front agent ${frontMan} not found in network`);
  for (const tool of network.tools || []) {
    for (const ref of tool.function?.tools || []) {
      if (typeof ref === "string" && !ref.startsWith("http") && !ref.startsWith("website_") && !names.has(ref)) {
        errors.push(`agent ${tool.name} references unknown agent ${ref}`);
      }
    }
  }
  return errors;
}

function expandInstructions(network, agent) {
  let text = agent.function.instructions || agent.function.description || "";
  const subs = network.commondefs?.replacement_strings || {};
  for (const [key, value] of Object.entries(subs)) text = text.split(`{${key}}`).join(value);
  return text;
}

async function callRouter(settings, messages, tools) {
  const base = settings.baseUrl.replace(/\/$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify({ model: settings.model, messages, tools: tools.length ? tools : undefined, tool_choice: tools.length ? "auto" : undefined }),
  });
  if (!res.ok) throw new Error(`router returned HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const msg = data.choices?.[0]?.message;
  if (!msg) throw new Error("router response contained no message");
  return msg;
}

function toolSchemas(network, agent, siteActions) {
  const byName = new Map(network.tools.map((t) => [t.name, t]));
  const schemas = [];
  for (const ref of agent.function.tools || []) {
    if (typeof ref !== "string") continue;
    if (ref.startsWith("website_")) {
      const action = siteActions[ref.slice("website_".length)];
      if (action) schemas.push({ type: "function", function: { name: ref, description: action.description, parameters: action.parameters } });
    } else if (byName.has(ref)) {
      const sub = byName.get(ref);
      schemas.push({ type: "function", function: { name: ref, description: sub.function.description, parameters: sub.function.parameters || { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } });
    }
  }
  return schemas;
}

// Run one agent (and, recursively, the specialists it delegates to).
// budget bounds total model calls so a runaway graph fails closed.
export async function runAgent({ network, agentName, query, settings, siteActions, onEvent = () => {}, budget = { calls: 0, max: 12 }, depth = 0 }) {
  if (depth > 3) throw new Error("agent delegation depth limit reached");
  const agent = network.tools.find((t) => t.name === agentName);
  if (!agent) throw new Error(`unknown agent: ${agentName}`);
  const messages = [
    { role: "system", content: expandInstructions(network, agent) },
    { role: "user", content: query },
  ];
  const schemas = toolSchemas(network, agent, siteActions);
  for (let step = 0; step < 6; step++) {
    if (++budget.calls > budget.max) throw new Error("execution budget exceeded — stopping");
    onEvent({ type: "model", agent: agentName, step });
    const msg = await callRouter(settings, messages, schemas);
    if (!msg.tool_calls?.length) return msg.content || "";
    messages.push(msg);
    for (const call of msg.tool_calls) {
      const name = call.function.name;
      let args = {};
      try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* keep {} */ }
      onEvent({ type: "tool", agent: agentName, tool: name, args });
      let result;
      try {
        if (name.startsWith("website_")) {
          const action = siteActions[name.slice("website_".length)];
          if (!action) throw new Error(`unregistered site action ${name}`);
          result = await action.handler(args, { viaAgent: agentName });
        } else {
          result = await runAgent({ network, agentName: name, query: args.query || query, settings, siteActions, onEvent, budget, depth: depth + 1 });
        }
      } catch (err) {
        result = { status: "error", reason: String(err.message || err) };
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: typeof result === "string" ? result : JSON.stringify(result) });
    }
  }
  throw new Error(`agent ${agentName} exceeded its step limit`);
}

// Peer protocol: URL's final component is the network name; the manifest is
// fetched from the preceding path. Caller must obtain consent BEFORE calling
// this (the UI shows the destination origin). No credentials are attached.
export async function loadPeerNetwork(peerUrl) {
  const url = new URL(peerUrl);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("peer networks must be served over HTTPS");
  }
  const parts = url.pathname.split("/").filter(Boolean);
  const networkName = parts.pop();
  if (!networkName) throw new Error("peer URL must end with the network name");
  const base = `${url.origin}/${parts.join("/")}${parts.length ? "/" : ""}`;
  const manifestRes = await fetch(`${base}agent-manifest.json`, { credentials: "omit" });
  if (!manifestRes.ok) throw new Error(`peer manifest fetch failed: HTTP ${manifestRes.status}`);
  const manifest = await manifestRes.json();
  const entry = (manifest.networks || []).find((n) => n.name === networkName);
  if (!entry) throw new Error(`peer site does not publish a network named ${networkName}`);
  const netRes = await fetch(new URL(entry.hocon, base), { credentials: "omit" });
  if (!netRes.ok) throw new Error(`peer network fetch failed: HTTP ${netRes.status}`);
  const network = await netRes.json();
  const errors = validateNetwork(network, entry.front_man);
  if (errors.length) throw new Error(`peer network failed validation: ${errors.join("; ")}`);
  return { manifest, entry, network, base };
}
