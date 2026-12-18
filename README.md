# SiagaWeb — Family Disaster Readiness Agents

An open agentic website for the Open Agentic Web Challenge. Five agents published in
`siaga_web.network.json` help Indonesian families build a flood / earthquake / fire
readiness plan: risk profile, go-bag quantities, a budget-phased shopping list in rupiah,
and a family communication plan — applied live to the page through registered site actions.

The repository root is the site root.

## Run locally

From the repository root:

```shell
python3 -m http.server 8080
# open http://127.0.0.1:8080/
```

No key needed: the deterministic on-page planner runs every site action. Add your own
OpenAI-compatible key (Mozilla Otari, OpenRouter, …) under "AI model settings" to run the
full five-agent network in your browser. Your key stays in your browser and is sent only
to your chosen router.

## Layout

- `index.html`, `styles.css`, `app.js` — the website and chat UI
- `agent-manifest.json` — published manifest (network, front agent, BYOK, peer policy)
- `siaga_web.network.json` — resolved, data-only agent network (Neuro SAN model)
- `links.json` — peer-network bindings
- `runtime/runtime.js` — original browser runtime: validation, agent loop, site-action
  dispatch, consent-first peer loading, bounded execution
- `site-actions.js` — registered site actions + readiness catalogue/planner
- `.well-known/agent-card.json` — discovery metadata
- `.nojekyll` — ensures GitHub Pages publishes `.well-known/agent-card.json`

## Live artifacts

Live site: https://sdwous.github.io/siagaweb/

- `agent-manifest.json`: https://sdwous.github.io/siagaweb/agent-manifest.json
- `siaga_web.network.json`: https://sdwous.github.io/siagaweb/siaga_web.network.json
- `links.json`: https://sdwous.github.io/siagaweb/links.json
- `.well-known/agent-card.json`: https://sdwous.github.io/siagaweb/.well-known/agent-card.json

## Safety

Planning aid only, not an official warning service. Follow BMKG, BNPB and local
authorities in a real emergency. Prices are labelled planning estimates.
