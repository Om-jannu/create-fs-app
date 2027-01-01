<!-- if docker -->
## Docker

- `docker-compose.yml` runs only the database. The backend and frontend run on the host with `{{PACKAGE_MANAGER}} run dev`.
- `apps/backend/Dockerfile` and `apps/frontend/Dockerfile` build from the project root and install from `{{LOCKFILE}}`: run `{{PACKAGE_MANAGER}} install` first. See `README.md` for the `docker build` and `docker run` commands.
<!-- end -->
