# Claude Code — 25 Tools: Windows & Malham Company OS Audit

Source list: https://mahmdafifi.com/claude/
Audit date: 2026-12-19

## Important status
This file is an integration inventory, not proof that software has been installed on a user's Windows computer. Remote installation requires an authenticated Windows terminal or an approved computer-control session. Do not claim a tool is installed until its local installation and a smoke test are confirmed.

## Safety policy
- Review each repository's README, install script, dependencies, permissions, hooks, MCP servers, and network behavior before execution.
- Do not run arbitrary `curl | powershell`, `irm | iex`, or unreviewed post-install scripts.
- Install in small batches, one tool at a time, and keep a rollback note.
- Never place API keys, OAuth secrets, cookies, or access tokens in this repository.
- For tools that access Reddit/X/LinkedIn or other accounts, use a separate account where appropriate and obtain explicit user approval before authentication.
- A tool listed here is not automatically approved for production use.

## Inventory

| # | Tool | Repository | Type / likely environment | Company OS use | Status |
|---|---|---|---|---|---|
| 1 | Ponytail | https://github.com/DietrichGebert/ponytail | Claude Code plugin / agent skill; also has other-agent instructions | Code review and lean implementation | Review before install |
| 2 | Unslop | https://github.com/heydamir/unslop | Claude skill | UI polish and design critique | Review before install |
| 3 | Elephant Goldfish Model | https://github.com/google/elephant-goldfish-model | Agent plugin / planning workflow | Independent plan and document review | Review before install |
| 4 | Agent Reach | https://github.com/Panniantong/Agent-Reach | CLI + skill; not a marketplace plugin | Prospect and public-web research | Separate CLI audit; account access risk |
| 5 | Claude Code Setup | https://github.com/anthropics/claude-plugins-official/tree/main/plugins/claude-code-setup | Official Claude Code plugin | Recommend project hooks, skills, MCP and agents | Official source; install through Claude Code discovery |
| 6 | Superpowers | https://github.com/obra/superpowers | Agent skills / Claude Code plugin | Planning, TDD and implementation workflow | Review before install |
| 7 | Matt Pocock Skills | https://github.com/mattpocock/skills | Agent skills | Engineering questions, tests and debugging | Review before install |
| 8 | Document Skills | https://github.com/anthropics/skills | Agent skills | Word, Excel, PowerPoint and PDF workflows | Official source; select relevant skills |
| 9 | Graphify | https://github.com/Graphify-Labs/graphify | CLI + agent skill | Codebase and document knowledge graph | Review dependencies and local processing |
| 10 | gstack | https://github.com/garrytan/gstack | Claude Code / coding-agent workflows | Code review, browser QA and destructive-command guard | Review permissions and browser automation |
| 11 | claude-mem | https://github.com/thedotmack/claude-mem | Persistent memory plugin for coding agents | Project context between sessions | Review what is stored and retention controls |
| 12 | career-ops | https://github.com/career-ops-hq/career-ops | Local CLI + agent workflow | Job search and application preparation | Separate CLI audit; user approves submissions |
| 13 | i-have-adhd | https://github.com/ayghri/i-have-adhd | Agent skill | Concise numbered task outputs | Review before install |
| 14 | Marketing Skills | https://github.com/coreyhaines31/marketingskills | Agent skills | SEO, copywriting and conversion workflows | Review before install |
| 15 | Knowledge Work Plugins | https://github.com/anthropics/knowledge-work-plugins | Claude Cowork plugins | Sales, support, finance, legal and data workflows | Official source; choose relevant plugins |
| 16 | Claude HUD | https://github.com/jarrodwatts/claude-hud | Claude Code UI/status plugin | Developer session visibility | Claude Code-specific; review hooks |
| 17 | PM Skills | https://github.com/phuryn/pm-skills | Agent skills / commands / plugins | Product planning and PRDs | Review before install |
| 18 | Compound Engineering | https://github.com/EveryInc/compound-engineering-plugin | Multi-agent engineering plugin | Learning loop, planning and review | Review permissions and workflow |
| 19 | Security Guidance | https://github.com/anthropics/claude-plugins-official/tree/main/plugins/security-guidance | Official Claude Code hooks/plugin | Security review and secret detection | Hooks are local-code-agent only; review behavior |
| 20 | sepia | https://github.com/Nanako0129/sepia | Agent skill / plugins | Reduce generic AI-style prose | Review before install |
| 21 | Context Mode | https://github.com/mksglu/context-mode | Local plugin for coding agents | Reduce tool-output context load | Review sandboxing and local data handling |
| 22 | VibeWise | https://github.com/nykooi1/vibe-wise | Claude Code / Codex plugin | Explain code changes and learning | Review before install |
| 23 | designlang (design-extract repository) | https://github.com/Manavarya09/design-extract | CLI + MCP server + browser extension | Extract design systems for Company OS UI | Review browser extension and MCP permissions |
| 24 | Claude Video Vision | https://github.com/jordanrendric/claude-video-vision | Claude Code plugin | Analyze user-provided videos and tutorials | Review media dependencies and local processing |
| 25 | Harness | https://github.com/revfactory/harness | Meta-skill for domain-specific agent teams | Design specialist agent teams | Review generated agents and permissions |

## Deployment split

### A. Windows workstation (not yet installed)
Prerequisites to verify locally:
1. Windows 10/11, PowerShell 7 recommended.
2. Git for Windows.
3. Node.js LTS and npm (for Node-based CLIs).
4. Python 3.11+ and uv only where a repository requires them.
5. Claude Code installed and authenticated with a plan/account that supports it.
6. A clean working directory and a backup of existing Claude Code settings.

Do not install all 25 in one bulk command. Start with a low-risk batch of skills, then add hooks, MCP servers, browser automation and standalone CLIs only after reviewing their exact install instructions.

### B. Malham Company OS (web application)
Company OS is a web app backed by Cloudflare Workers AI and KV. Claude Code plugins do not automatically run inside this web app. Integration requires translating compatible skill instructions into explicit server-side workflows or controlled tool adapters. Do not expose local hooks, shell commands, browser cookies, or MCP credentials to the public browser.

Recommended staged integrations:
- Planning and product: Elephant Goldfish Model, PM Skills, Superpowers.
- Engineering quality: Ponytail, gstack, Security Guidance, Compound Engineering.
- Store content and growth: Marketing Skills, Document Skills, sepia.
- Research: Agent Reach only through a separately secured backend and user-approved accounts.
- Knowledge and memory: Graphify and claude-mem only after storage/retention design review.
- Visual and media: Unslop, design-extract, Claude Video Vision after permission review.

## Installation acceptance checklist
For each tool, record: repository commit/tag, install command, files changed, permissions granted, secrets required (never store values here), smoke-test result, rollback command, and date. Mark as Installed only after the local test passes.
