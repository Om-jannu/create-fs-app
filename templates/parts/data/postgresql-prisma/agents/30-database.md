## Database (PostgreSQL, Prisma)

The connection string is `DATABASE_URL` in `apps/backend/.env`.

<!-- if docker -->
Start the database with Docker Compose: `docker compose up -d postgres`.
<!-- end -->
<!-- if not docker -->
A PostgreSQL 16 server must be running; point `DATABASE_URL` at it.
<!-- end -->

```bash
{{run backend prisma:migrate}}       # after editing schema.prisma: create and apply a migration
{{run backend prisma:migrate:prod}}  # apply the existing migrations (production)
{{run backend prisma:push}}          # push the schema without a migration (prototyping only)
{{run backend prisma:generate}}      # regenerate the Prisma client (also runs on install)
{{run backend prisma:studio}}        # browse the data
```
