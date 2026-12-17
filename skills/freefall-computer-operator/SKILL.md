---
name: freefall-computer-operator
description: Use Freefall as a voice-and-screen computer-use agent. Apply when the user asks to operate desktop apps, navigate the screen, click/type/scroll by voice or text, or connect another agent through Freefall's local MCP server. Check platform support first; Windows and Linux are preview builds.
---

# Freefall Computer Operator

## Source
- Upstream: https://github.com/walidboulanouar/freefall
- License: MIT
- Purpose: voice-and-screen desktop agent with a planner, fast decision checks, a safety gate, and a local executor.

## Platform check
- macOS 14+ on Apple silicon is the primary supported desktop app.
- Windows x64 MSI and Linux x86_64 AppImage are preview builds. Expect rough edges; do not describe them as stable.
- Confirm the user's OS and CPU architecture before giving installation instructions.

## Windows installation (preview)
1. Open the official releases page: https://github.com/walidboulanouar/freefall/releases/latest
2. Download the Windows x64 MSI asset from that release.
3. Verify that the file came from the official walidboulanouar/freefall GitHub release. The Windows MSI may not be code-signed; do not advise disabling Windows security protections to force installation.
4. Run the MSI and follow the installer prompts.
5. Launch Freefall and start in Demo/dry-run mode before connecting a real model or enabling live input.
6. If the Windows build fails, capture the exact error and consult the upstream issues/releases; do not invent unsupported fixes.

## Safe first-run workflow
1. Explain that Freefall can process screen content, voice, and text from the active app.
2. Start with Demo or dry-run. A dry run plans and previews actions without injecting clicks or keystrokes.
3. Review the model/provider and data-sharing disclosure before accepting.
4. Grant only the operating-system permissions the app actually requests, and only after the user understands why they are needed.
5. Keep confirmation gates enabled for sending messages, deleting content, purchases/payments, and entering credentials.
6. Explain the stop control documented by the installed version. Upstream documentation describes pressing Esc twice to stop; verify the current version before relying on the shortcut.
7. Switch to real execution only after the user explicitly approves the specific task.

## MCP integration
- Freefall provides a local MCP server so compatible agents can request screen observation and actions through the same safety gate.
- Use the upstream documentation for the exact command, transport, authentication token, and supported tools for the installed version: https://github.com/walidboulanouar/freefall
- Keep the MCP endpoint bound to localhost. Treat its bearer token as a secret; never publish it or expose the server to the public internet.
- Do not assume that installing this Skill installs Freefall, starts its MCP server, grants OS permissions, or connects it to another agent. Those are separate setup steps.

## Privacy and security
- Before use, tell the user what may leave the computer: screen frames, voice while listening/live mode is enabled, and relevant app text, sent to the model provider they selected.
- Prefer a local model when the user requires local-only processing; still verify the actual configuration.
- Never ask the user to paste API keys or MCP bearer tokens into chat. Guide them to the app's secure settings or local environment.
- Do not operate password fields, submit forms, send messages, delete files, or make purchases without explicit task-specific confirmation.
- Stop or pause immediately when the user asks, or when the user takes over mouse/keyboard input.

## Assistant behavior
- Distinguish clearly between: (a) Skill saved in the Skills Hub, (b) Freefall app installed on the user's computer, and (c) MCP connected to an agent. Never claim one implies the others.
- When the user asks to install Freefall, first establish OS and architecture if unknown. Provide the official release link and guide the user through the installer; do not claim remote installation unless a real computer-control tool completed it.
- When troubleshooting, request the exact error text or screenshot and work from that evidence.
