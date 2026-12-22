# Sourcing Desk — Open Procurement

A mock buyer-side procurement page built in the Open Agentic Web format for the Open Agentic Web Challenge. It runs on a separate GitHub Pages origin from AIworkboard:

- Live: `https://isgudtek.github.io/procurement/`
- Provider network: `https://aiworkboard.github.io/aiworkboard` (only provider in this build)

## What it does

A buyer describes the AI training or data annotation work they need. The procurement agent calls the live AIworkboard provider network, compares grounded offers, and places job-detail and apply links in the **Apply handoff** panel. The visitor must press **Accept & open apply link**; nothing is submitted automatically.

## Open Agentic Web files

- `agent-manifest.json` — procurement network manifest, publisher-funded default inference, BYOK router, `allowed_peers` for AIworkboard, action catalog.
- `procurement.network.json` — one buyer-side agent, `procurement_agent`, with the remote provider tool `https://aiworkboard.github.io/aiworkboard` and local read action `website_get_procurement_state`.
- `site-actions.js` / `procurement-state.js` — read-only provider directory action.
- `bridge/` — action bridge sharing only `get_procurement_state` with caller origins `["*"]`.
- `runtime/` — browser runtime copied from AIworkboard, including the optional **Gemini Nano (local)** provider (`nano.js`, `browser://nano`) for on-device inference through Chrome's Prompt API.
- `site.js` — runtime boot, local sample briefs, linkify, and apply handoff parsing.
- `index.html` / `styles.css` — landing page and chat UI.

## Inference

- Default: publisher-funded Worker `https://aiworkboard-bob.tazzcderq.workers.dev/v1` (shared with AIworkboard; `https://isgudtek.github.io` is allowlisted in the Worker).
- BYOK: direct provider key route (`https://api.tokenfactory.eu-south1.nebius.com/v1` by default).
- On-device: **Gemini Nano (local)** under AI model settings (`browser://nano`) when Chrome exposes `window.LanguageModel`; no key and no network call.

## Local check

```bash
node <agentic-web>/skills/agentify-website/scripts/serve_site.mjs . --port 8080 --open-as 127.0.0.1
node <agentic-web>/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site --scripted-only
```

For the published site:

```bash
node <agentic-web>/conformance/check_site.mjs https://isgudtek.github.io/procurement/
```
