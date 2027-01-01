## Commands

Run these from the project root. `{{PACKAGE_MANAGER}} run <script>` runs the script in every app through Turborepo.

```bash
{{PACKAGE_MANAGER}} install
{{PACKAGE_MANAGER}} run dev          # frontend on :3000, backend on :3001 (GET /health)
{{PACKAGE_MANAGER}} run build
{{PACKAGE_MANAGER}} run test         # Vitest in both apps, no database needed
{{PACKAGE_MANAGER}} run check-types  # tsc in both apps
<!-- if eslint -->
{{PACKAGE_MANAGER}} run lint
<!-- end -->
<!-- if prettier -->
{{PACKAGE_MANAGER}} run format       # Prettier, rewrites files
<!-- end -->
```

One app only:

```bash
{{run backend test}}
{{run backend check-types}}
{{run frontend test}}
{{run frontend check-types}}
<!-- if eslint -->
{{run backend lint}}
{{run frontend lint}}
<!-- end -->
```
