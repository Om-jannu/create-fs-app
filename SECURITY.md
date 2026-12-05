# Security Policy

## Supported Versions

Only the latest published version of `create-fs-app` is actively supported
with security fixes.

| Version | Supported |
| ------- | --------- |
| 3.x (latest) | ✅ |
| 2.x          | ❌ (end of life, upgrade with `npx create-fs-app@latest`) |
| < 2.0        | ❌ |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, use GitHub's [private vulnerability reporting](https://github.com/Om-jannu/create-fs-app/security/advisories/new)
feature for this repository (**Security** tab → **Report a vulnerability**).
This opens a private advisory visible only to you and the maintainer, so the
issue can be discussed and fixed before any public disclosure.

When reporting, please include:

- A description of the vulnerability and its potential impact
- Steps to reproduce (a minimal repro is very helpful)
- The affected version(s) of `create-fs-app`

You can expect an initial response within a few days. If the report is
confirmed, a fix will be prioritized and a new version published; you'll be
credited in the advisory unless you'd prefer to remain anonymous.

## Scope

This policy covers the `create-fs-app` CLI itself (this repository). Vulnerabilities
in scaffolded project templates (the `templates/` folder of this repository) are also in
scope: report them the same way.
