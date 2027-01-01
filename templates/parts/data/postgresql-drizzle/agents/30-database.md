## Database (PostgreSQL, Drizzle)

The connection string is `DATABASE_URL` in `apps/backend/.env`.

<!-- if docker -->
Start the database with Docker Compose: `docker compose up -d postgres`.
<!-- end -->
<!-- if not docker -->
A PostgreSQL 19 server must be running; point `DATABASE_URL` at it.
<!-- end -->

```bash
{{run backend db:push}}      # apply the schema in src/data/schema.ts to the database
{{run backend db:generate}}  # generate a SQL migration from the schema
{{run backend db:migrate}}   # apply the SQL migrations
{{run backend db:studio}}    # browse the data
```
