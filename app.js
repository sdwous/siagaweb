import { createActions } from "./site-actions.js";
import { validateNetwork, runAgent, loadPeerNetwork } from "./runtime/runtime.js";

const state = {
  household: { people: 4, babies: 1, elderly: 1, pets: 0, hazard: "flood", days: 3, budget: 750000, city: "Demak, Central Java" },
  plan: null,
  done: {},
};
const $ = (id) => document.getElementById(id);
const rp = (n) => "Rp" + Math.round(n).toLocaleString("id-ID");
let network = null;

function trace(text) {
  const li = document.createElement("li");
  li.textContent = text;
  $("trace").appendChild(li);
  $("trace").scrollTop = $("trace").scrollHeight;
}

function render() {
  const h = state.household;
  $("f-people").value = h.people; $("f-babies").value = h.babies; $("f-elderly").value = h.elderly;
  $("f-pets").value = h.pets; $("f-hazard").value = h.hazard; $("f-days").value = h.days;
  $("f-budget").value = h.budget; $("f-city").value = h.city || "";
  const box = $("plan-items");
  box.innerHTML = "";
  if (!state.plan) return;
  const p = state.plan;
  const doneCount = p.items.filter((i) => state.done[i.id]).length;
  $("plan-summary").innerHTML =
    `<strong>${h.people} people · ${h.hazard} · ${h.days} days · ${h.city || ""}</strong><br>` +
    `Full kit estimate <strong>${rp(p.total)}</strong> · buy-now phase <strong>${rp(p.buyNowTotal)}</strong> of ${rp(p.budget)} budget` +
    (p.remaining > 0 ? ` (${rp(p.remaining)} left for the next phase)` : "") +
    `<br>Checklist progress: ${doneCount}/${p.items.length} items ready.`;
  for (const phase of ["buy-now", "buy-next", "nice-to-have"]) {
    const items = p.items.filter((i) => i.phase === phase);
    if (!items.length) continue;
    const sec = document.createElement("div");
    sec.className = "phase";
    sec.innerHTML = `<h4>${phase.replace("-", " ")} — ${rp(items.reduce((s, i) => s + i.subtotal, 0))}</h4>`;
    for (const item of items) {
      const row = document.createElement("label");
      row.className = "item" + (state.done[item.id] ? " done" : "");
      row.innerHTML = `<input type="checkbox" ${state.done[item.id] ? "checked" : ""} aria-label="Mark ${item.name} ready">
        <span class="grow"><span class="name">${item.name}</span><br><span class="note">${item.note}</span></span>
        <span class="price">${item.qty} × ${item.unit}<br><strong>${rp(item.subtotal)}</strong></span>`;
      row.querySelector("input").addEventListener("change", async (e) => {
        await actions.toggle_checklist_item.handler({ id: item.id, done: e.target.checked });
        trace(`site action toggle_checklist_item(${item.id}, ${e.target.checked})`);
      });
      sec.appendChild(row);
    }
    box.appendChild(sec);
  }
}

const actions = createActions(state, render);

function addMsg(who, text, cls) {
  const div = document.createElement("div");
  div.className = `msg ${cls}`;
  div.innerHTML = `<span class="who">${who}</span>`;
  div.appendChild(document.createTextNode(text));
  $("chat").appendChild(div);
  $("chat").scrollTop = $("chat").scrollHeight;
  return div;
}

function readForm() {
  return {
    people: +$("f-people").value || 1, babies: +$("f-babies").value || 0,
    elderly: +$("f-elderly").value || 0, pets: +$("f-pets").value || 0,
    hazard: $("f-hazard").value, days: +$("f-days").value || 3,
    budget: +$("f-budget").value || 0, city: $("f-city").value.trim(),
  };
}

$("household-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await actions.build_family_plan.handler(readForm());
  trace(`site action build_family_plan → total ${rp(res.total)}, buy-now ${rp(res.buyNowTotal)}`);
});

// --- Deterministic on-page planner (no key): same site actions, honest label.
function parseRequest(text) {
  const t = text.toLowerCase();
  const h = { ...state.household };
  const people = t.match(/(\d+)\s*(people|adults|person|orang)/);
  if (people) h.people = +people[1];
  if (/baby|toddler|infant|bayi/.test(t)) h.babies = Math.max(1, h.babies);
  if (/grandmother|grandfather|elderly|nenek|kakek|lansia/.test(t)) h.elderly = Math.max(1, h.elderly);
  if (/cat|dog|pet|kucing|anjing/.test(t)) h.pets = Math.max(1, h.pets);
  if (/earthquake|quake|gempa/.test(t)) h.hazard = "earthquake";
  else if (/fire|kebakaran/.test(t)) h.hazard = "fire";
  else if (/flood|banjir/.test(t)) h.hazard = "flood";
  const days = t.match(/(\d+)[-\s]?day/);
  if (days) h.days = +days[1];
  const budget = t.replace(/[.,](?=\d{3}\b)/g, "").match(/rp\s*([\d.]+)/);
  if (budget) h.budget = parseInt(budget[1].replace(/\./g, ""), 10);
  return h;
}

async function demoReply(text) {
  const h = parseRequest(text);
  trace("siaga_front → risk_assessor (on-page planner, no key)");
  trace("siaga_front → kit_planner → website_build_family_plan");
  const res = await actions.build_family_plan.handler(h);
  trace("siaga_front → budget_planner (phases vs budget)");
  trace("siaga_front → comms_planner (meeting points)");
  const buyNow = res.items.filter((i) => i.phase === "buy-now");
  const later = res.items.filter((i) => i.phase !== "buy-now");
  const risks = {
    flood: "Flood risks first: documents and medication above water level, dry bag packed, evacuation route to higher ground agreed before water rises.",
    earthquake: "Earthquake risks first: helmets and shoes by each bed, heavy furniture anchored, drop-cover-hold practised with every member.",
    fire: "Fire risks first: extinguisher in the kitchen, smoke alarms tested, two exit routes from every bedroom, never use the lift.",
  }[h.hazard];
  return [
    `Plan built for ${h.people} people (${h.babies} baby/toddler, ${h.elderly} elderly, ${h.pets} pet), ${h.hazard}, ${h.days} days.`,
    risks,
    `Buy now (${rp(res.buyNowTotal)} of ${rp(res.budget)}): ${buyNow.map((i) => `${i.name} ×${i.qty}`).join("; ") || "nothing fits this budget yet — start with water"}.`,
    later.length ? `Later phases (${rp(res.total - res.buyNowTotal)} more): ${later.map((i) => i.name).join("; ")}.` : "The full kit fits your budget.",
    "Family comms: pick one out-of-area contact everyone calls, two meeting points (near home + outside the neighbourhood), and printed contact cards in every go-bag.",
    "Next action: tick off what you already own in the checklist, then buy the first buy-now item today.",
    "(On-page planner — add your own LLM key in AI model settings to run the full five-agent network.)",
  ].join("\n\n");
}

function settings() {
  try { return JSON.parse(localStorage.getItem("siaga-byok") || "null"); } catch { return null; }
}

async function handleChat(text) {
  addMsg("YOU", text, "user");
  const s = settings();
  if (!s?.apiKey || !network) {
    addMsg("SIAGA · ON-PAGE PLANNER", await demoReply(text), "agent");
    return;
  }
  const thinking = addMsg("SIAGA_FRONT · YOUR KEY, YOUR ROUTER", "Working…", "agent");
  try {
    const reply = await runAgent({
      network, agentName: "siaga_front", query: text,
      settings: s, siteActions: actions,
      onEvent: (ev) => trace(ev.type === "model" ? `${ev.agent} → model (step ${ev.step + 1})` : `${ev.agent} → ${ev.tool}`),
    });
    thinking.lastChild.textContent = reply;
  } catch (err) {
    thinking.lastChild.textContent = `Agent run failed: ${err.message}. Falling back to the on-page planner.\n\n` + (await demoReply(text));
  }
}

$("chat-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("chat-input").value.trim();
  if (!text) return;
  $("chat-input").value = "";
  handleChat(text);
});
document.querySelectorAll("[data-sample]").forEach((b) => b.addEventListener("click", () => handleChat(b.dataset.sample)));

// --- BYOK settings
function refreshSettingsStatus() {
  const s = settings();
  $("s-status").textContent = s?.apiKey ? `Saved: ${s.model} via ${s.baseUrl}` : "No key saved — on-page planner active.";
  if (s) { $("s-base").value = s.baseUrl; $("s-model").value = s.model; }
}
$("s-save").addEventListener("click", () => {
  localStorage.setItem("siaga-byok", JSON.stringify({ baseUrl: $("s-base").value.trim(), model: $("s-model").value.trim(), apiKey: $("s-key").value.trim() }));
  $("s-key").value = "";
  refreshSettingsStatus();
  trace("BYOK settings saved in this browser (key never leaves except to your router)");
});
$("s-clear").addEventListener("click", () => { localStorage.removeItem("siaga-byok"); refreshSettingsStatus(); });

// --- Consent dialog
function askConsent(title, body) {
  return new Promise((resolve) => {
    $("consent-title").textContent = title;
    $("consent-body").textContent = body;
    const dlg = $("consent");
    const done = (v) => { dlg.close(); $("consent-yes").onclick = $("consent-no").onclick = null; resolve(v); };
    $("consent-yes").onclick = () => done(true);
    $("consent-no").onclick = () => done(false);
    dlg.showModal();
  });
}

// --- Peer network loading (consent before any fetch; key never sent to peer)
$("peer-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = $("peer-url").value.trim();
  if (!url) return;
  let origin;
  try { origin = new URL(url).origin; } catch { $("peer-result").textContent = "That is not a valid URL."; return; }
  const ok = await askConsent("Contact a peer agentic website?",
    `SiagaWeb will fetch the agent manifest and network definition from ${origin}. Nothing about you is sent, and your LLM key (if saved) is never sent to this peer — it only goes to your chosen router.`);
  if (!ok) { trace(`peer contact declined: ${origin}`); $("peer-result").textContent = "Declined — nothing was fetched."; return; }
  trace(`peer contact approved: ${origin}`);
  try {
    const peer = await loadPeerNetwork(url);
    trace(`peer network loaded: ${peer.entry.name} (front agent ${peer.entry.front_man}, ${peer.network.tools.length} agents)`);
    const s = settings();
    if (s?.apiKey) {
      const reply = await runAgent({
        network: peer.network, agentName: peer.entry.front_man,
        query: "Introduce your network in two sentences: who you help and what you can do.",
        settings: s, siteActions: {},
        onEvent: (ev) => trace(`peer ${ev.agent} → ${ev.type === "model" ? "model" : ev.tool}`),
      });
      $("peer-result").innerHTML = `<div class="msg agent"><span class="who">PEER · ${peer.entry.name}</span></div>`;
      $("peer-result").querySelector(".msg").appendChild(document.createTextNode(reply));
    } else {
      $("peer-result").innerHTML = `<div class="msg agent"><span class="who">PEER · ${peer.entry.name}</span></div>`;
      $("peer-result").querySelector(".msg").appendChild(document.createTextNode(
        `${peer.manifest.brand || peer.entry.name}: ${peer.entry.description || peer.network.metadata?.description || ""} Agents: ${peer.network.tools.map((t) => t.name).join(", ")}. Add your LLM key above to run this peer network in your browser.`));
    }
  } catch (err) {
    trace(`peer load failed: ${err.message}`);
    $("peer-result").textContent = `Peer load failed: ${err.message}`;
  }
});

// --- Export / print
$("export-plan").addEventListener("click", () => {
  if (!state.plan) return;
  const h = state.household, p = state.plan;
  const lines = [`SiagaWeb readiness plan — ${h.people} people, ${h.hazard}, ${h.days} days, ${h.city}`,
    `Full estimate ${rp(p.total)} · buy-now ${rp(p.buyNowTotal)} of ${rp(p.budget)}`, ""];
  for (const phase of ["buy-now", "buy-next", "nice-to-have"]) {
    const items = p.items.filter((i) => i.phase === phase);
    if (!items.length) continue;
    lines.push(phase.toUpperCase());
    for (const i of items) lines.push(`[${state.done[i.id] ? "x" : " "}] ${i.name} — ${i.qty} ${i.unit} — ${rp(i.subtotal)} (${i.note})`);
    lines.push("");
  }
  lines.push("Family comms: one out-of-area contact; two meeting points; printed contact cards in every go-bag.");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
  a.download = "siagaweb-plan.txt";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("print-plan").addEventListener("click", () => window.print());

// --- Boot: load + validate our own published network exactly as a peer would.
(async () => {
  try {
    const manifest = await (await fetch("./agent-manifest.json")).json();
    const entry = manifest.networks[0];
    network = await (await fetch(entry.hocon)).json();
    const errors = validateNetwork(network, entry.front_man);
    trace(errors.length ? `network validation FAILED: ${errors.join("; ")}` : `network ${entry.name} validated: ${network.tools.length} agents, front agent ${entry.front_man}`);
  } catch (err) {
    trace(`network load failed: ${err.message}`);
  }
  refreshSettingsStatus();
  await actions.build_family_plan.handler(state.household);
  trace("site action build_family_plan (initial household)");
  addMsg("SIAGA", "Halo! Tell me about your household — people, baby or elderly members, pets, your main hazard and budget — and I will build your readiness plan on this page. Try a sample above, or just press Build our plan.", "agent");
})();
