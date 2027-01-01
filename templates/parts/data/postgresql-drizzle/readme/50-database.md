<!-- if docker -->
### Start PostgreSQL

```bash
docker compose up -d postgres
```
<!-- end -->
<!-- if not docker -->
### Database

Point `DATABASE_URL` in `apps/backend/.env` at a PostgreSQL 19 server that you run yourself. The example URL assumes that server is on `localhost`, with user `postgres`, password `postgres` and a database named `{{PROJECT_NAME}}`.
<!-- end -->
