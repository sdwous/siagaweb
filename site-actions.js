// Registered site actions for SiagaWeb. The page UI and the agent network
// call the exact same handlers, so what an agent does is what the visitor
// sees change on the page. Prices are planning estimates in IDR (2026,
// typical Indonesian minimarket/marketplace ranges), labelled as estimates.

export const CATALOG = [
  { id: "water", name: "Drinking water", unit: "litre", perPersonDay: 3, price: 4000, priority: 1, note: "3 L per person per day; rotate every 6 months" },
{ id: "pet", name: "Pet go-kit (food, leash/carrier, vaccination copy)", unit: "set", perPet: 1, price: 90000, priority: 2, note: "Pets are family; shelters may require carriers" },
{ id: "elderly", name: "Elderly kit (medication organiser, spare glasses, mobility aid check)", unit: "set", perElderly: 1, price: 70000, priority: 1, note: "Medication list card in wallet and go-bag" },
{ id: "baby", name: "Baby supplies (formula, diapers, wipes) — 3 days", unit: "set", perBaby: 1, price: 180000, priority: 1, note: "Ready-to-drink formula avoids unsafe water" },
  { id: "rice-meals", name: "Ready meals / rice + canned protein", unit: "meal pack", perPersonDay: 2, price: 12000, priority: 1, note: "No-cook options first in case gas/power is out" },
  { id: "first-aid", name: "First-aid kit (wound care, antiseptic, ORS)", unit: "kit", fixed: 1, price: 85000, priority: 1, note: "Add personal medication for 7 days" },
  { id: "torch", name: "LED torch + spare batteries", unit: "set", fixed: 2, price: 45000, priority: 1, note: "One per adult; headlamp for hands-free evacuation" },
  { id: "powerbank", name: "Power bank 10,000 mAh (kept charged)", unit: "unit", fixed: 1, price: 150000, priority: 2, note: "Charge monthly; keep cables for every phone" },
  { id: "whistle", name: "Whistle", unit: "piece", perPerson: 1, price: 8000, priority: 1, note: "Signal rescuers without shouting" },
  { id: "raincoat", name: "Raincoat / poncho", unit: "piece", perPerson: 1, price: 35000, priority: 2, hazard: "flood", note: "Flood evacuation staple" },
  { id: "drybag", name: "Dry bag for documents & phones", unit: "piece", fixed: 1, price: 60000, priority: 2, hazard: "flood", note: "KTP, KK, certificates, cash in sealed plastic inside" },
  { id: "boots", name: "Rubber boots", unit: "pair", perAdult: 1, price: 75000, priority: 3, hazard: "flood", note: "Floodwater hides glass, nails and open drains" },
  { id: "helmet", name: "Safety helmet", unit: "piece", perPerson: 1, price: 90000, priority: 2, hazard: "earthquake", note: "Falling debris is the main quake injury" },
  { id: "dustmask", name: "Dust masks (N95/KN95)", unit: "pack of 5", fixed: 1, price: 40000, priority: 2, hazard: "earthquake", note: "For dust after building damage" },
  { id: "extinguisher", name: "Fire extinguisher 1 kg (APAR)", unit: "unit", fixed: 1, price: 220000, priority: 1, hazard: "fire", note: "Kitchen placement; check pressure gauge yearly" },
  { id: "smoke-alarm", name: "Smoke alarm", unit: "unit", fixed: 2, price: 110000, priority: 2, hazard: "fire", note: "Bedroom corridor + kitchen" },
  { id: "hygiene", name: "Hygiene kit (soap, toothbrush, tissue, sanitary pads)", unit: "kit", perPerson: 1, price: 30000, priority: 2, note: "Include hand sanitiser and wet wipes" },
  { id: "blanket", name: "Emergency blanket / sarong", unit: "piece", perPerson: 1, price: 25000, priority: 3, note: "Warmth, shade, privacy, improvised stretcher" },
  { id: "cash", name: "Small-denomination cash reserve", unit: "envelope", fixed: 1, price: 200000, priority: 2, note: "ATMs and e-wallets fail without power/network" },
  { id: "radio", name: "Battery / hand-crank radio", unit: "unit", fixed: 1, price: 130000, priority: 3, note: "Official info when mobile networks are down" },
];

export function buildPlan(h) {
  const adults = Math.max(0, h.people - h.babies - h.elderly);
  const items = [];
  for (const item of CATALOG) {
    if (item.hazard && item.hazard !== h.hazard) continue;
    let qty = 0;
    if (item.perPersonDay) qty = Math.ceil(item.perPersonDay * h.people * h.days);
    else if (item.perPerson) qty = item.perPerson * h.people;
    else if (item.perAdult) qty = item.perAdult * Math.max(1, adults);
    else if (item.perBaby) qty = item.perBaby * h.babies;
    else if (item.perElderly) qty = item.perElderly * h.elderly;
    else if (item.perPet) qty = item.perPet * h.pets;
    else if (item.fixed) qty = item.fixed;
    if (qty <= 0) continue;
    items.push({ ...item, qty, subtotal: qty * item.price });
  }
  // Life-safety first, catalogue order within a priority (water before meals,
  // baby/elderly kits before comfort). Greedy fill: a costly item that does
  // not fit is deferred, cheaper essentials after it can still be buy-now.
  items.sort((a, b) => a.priority - b.priority);
  let spent = 0;
  for (const item of items) {
    if (spent + item.subtotal <= h.budget) { item.phase = "buy-now"; spent += item.subtotal; }
    else item.phase = item.priority < 3 ? "buy-next" : "nice-to-have";
  }
  const total = items.reduce((s, i) => s + i.subtotal, 0);
  return { items, total, buyNowTotal: spent, budget: h.budget, remaining: h.budget - spent };
}

export function createActions(state, render) {
  return {
    get_household_state: {
      description: "Read the household facts, current checklist and budget state shown on the page.",
      effect: "read",
      parameters: { type: "object", properties: {} },
      handler: async () => ({ status: "succeeded", household: state.household, plan: state.plan ? { total: state.plan.total, buyNowTotal: state.plan.buyNowTotal, budget: state.plan.budget, items: state.plan.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, subtotal: i.subtotal, phase: i.phase, done: !!state.done[i.id] })) } : null }),
    },
    set_household: {
      description: "Update household facts on the page form (people, babies, elderly, pets, hazard, days, budget IDR, city).",
      effect: "write",
      parameters: { type: "object", properties: { people: { type: "integer", minimum: 1, maximum: 20 }, babies: { type: "integer", minimum: 0 }, elderly: { type: "integer", minimum: 0 }, pets: { type: "integer", minimum: 0 }, hazard: { type: "string", enum: ["flood", "earthquake", "fire"] }, days: { type: "integer", minimum: 1, maximum: 14 }, budget: { type: "integer", minimum: 0 }, city: { type: "string" } } },
      handler: async (args) => { Object.assign(state.household, args); render(); return { status: "succeeded", household: state.household }; },
    },
    build_family_plan: {
      description: "Build (or rebuild) the readiness plan: quantities, phased shopping list against the budget, and the visible checklist. Optionally updates household facts first.",
      effect: "write",
      parameters: { type: "object", properties: { people: { type: "integer" }, babies: { type: "integer" }, elderly: { type: "integer" }, pets: { type: "integer" }, hazard: { type: "string", enum: ["flood", "earthquake", "fire"] }, days: { type: "integer" }, budget: { type: "integer" }, city: { type: "string" } } },
      handler: async (args) => {
        Object.assign(state.household, args);
        state.plan = buildPlan(state.household);
        render();
        return { status: "succeeded", household: state.household, total: state.plan.total, buyNowTotal: state.plan.buyNowTotal, budget: state.plan.budget, items: state.plan.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, unit: i.unit, subtotal: i.subtotal, phase: i.phase, note: i.note })) };
      },
    },
    toggle_checklist_item: {
      description: "Mark a checklist item done or not done by its id.",
      effect: "write",
      parameters: { type: "object", properties: { id: { type: "string" }, done: { type: "boolean" } }, required: ["id"] },
      handler: async ({ id, done }) => { state.done[id] = done !== undefined ? !!done : !state.done[id]; render(); return { status: "succeeded", id, done: state.done[id] }; },
    },
  };
}
