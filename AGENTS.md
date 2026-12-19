# Agent instructions

## Shared development standards
Read [shared skills](https://github.com/a-tsygankov/tools/tree/main/skills) and [release engineering](https://github.com/a-tsygankov/tools/blob/main/skills/release-engineering/SKILL.md). Preserve local rules. Independently bump each changed module; documentation-only changes require no runtime bump. Applicable web UIs must be installable PWAs with network-only UI version checks on startup, foreground and reconnect, preserving unsaved work. Use [reference implementation](https://github.com/a-tsygankov/tools/tree/main/skills/pwa-reference). Keep existing safety, offline and deployment gates; verify actual tests and deployment.
