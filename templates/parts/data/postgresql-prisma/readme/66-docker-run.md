<!-- if docker -->
Inside a container `localhost` is the container itself, so the backend reaches the PostgreSQL started by `docker compose up` on your machine through `host.docker.internal` (on Linux, add `--add-host=host.docker.internal:host-gateway` to `docker run`). `-e` replaces `DATABASE_URL` from `apps/backend/.env`, because `-e` takes precedence over `--env-file`. Docker reads `--env-file` values literally, so leave the other values in that file unquoted.

```bash
docker run -p 3001:3001 --env-file apps/backend/.env -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5432/{{PROJECT_NAME}}?schema=public" {{PROJECT_NAME}}-backend
```
<!-- end -->
