# SiagaWeb — Family Disaster Readiness Agents

An open agentic website for the Open Agentic Web Challenge. Five agents published in
`site/siaga_web.network.json` help Indonesian families build a flood / earthquake / fire
readiness plan: risk profile, go-bag quantities, a budget-phased shopping list in rupiah,
and a family communication plan — applied live to the page through registered site actions.

## Run locally
```shell
python3 -m http.server 8080 --directory site
# open http://127.0.0.1:8080/
```
No key needed: the deterministic on-page planner runs every site action. Add your own
OpenAI-compatible key (Mozilla Otari, OpenRouter, …) under "AI model settings" to run the
full five-agent network in your browser. Your key stays in your browser and is sent only
to your chosen router.

## Layout
- `site/index.html`, `site/styles.css`, `site/app.js` — the website and chat UI
- `site/agent-manifest.json` — published manifest (network, front agent, BYOK, peer policy)
- `site/siaga_web.network.json` — resolved, data-only agent network (Neuro SAN model)
- `site/links.json` — peer-network bindings
- `site/runtime/runtime.js` — original browser runtime: validation, agent loop, site-action
  dispatch, consent-first peer loading, bounded execution
- `site/site-actions.js` — registered site actions + readiness catalogue/planner
- `site/.well-known/agent-card.json` — discovery metadata
- `tools/validate.mjs` — local conformance checks (`node tools/validate.mjs`)

## Safety
Planning aid only, not an official warning service. Follow BMKG, BNPB and local
authorities in a real emergency. Prices are labelled planning estimates.
