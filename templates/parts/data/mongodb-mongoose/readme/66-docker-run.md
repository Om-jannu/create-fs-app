<!-- if docker -->
Inside a container `localhost` is the container itself, so the backend reaches the MongoDB started by `docker compose up` on your machine through `host.docker.internal` (on Linux, add `--add-host=host.docker.internal:host-gateway` to `docker run`). `-e` replaces `MONGODB_URI` from `apps/backend/.env`, because `-e` takes precedence over `--env-file`. Docker reads `--env-file` values literally, so leave the other values in that file unquoted.

```bash
docker run -p 3001:3001 --env-file apps/backend/.env -e MONGODB_URI="mongodb://mongo:mongo@host.docker.internal:27017/{{PROJECT_NAME}}?authSource=admin" {{PROJECT_NAME}}-backend
```
<!-- end -->
