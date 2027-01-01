## Database (PostgreSQL, Prisma)
The connection string is `DATABASE_URL` in `apps/backend/.env`.
<!-- if docker -->
Start the database with Docker Compose: `docker compose up -d postgres`.
<!-- end -->
<!-- if not docker -->
A PostgreSQL 19 server must be running; point `DATABASE_URL` at it.
<!-- end -->
```bash
{{run backend prisma:migrate}}       # after editing schema.prisma: plan and apply a migration
{{run backend prisma:migrate:prod}}  # apply the existing migrations (production)
{{run backend prisma:push}}          # update the database to the schema without a migration (prototyping only)
{{run backend prisma:emit}}          # re-emit the contract from schema.prisma (also runs on install)
{{run backend prisma:studio}}        # browse the data
```
