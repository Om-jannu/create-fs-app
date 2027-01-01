### Create the database tables

```bash
{{run backend prisma:migrate}}
```

`prisma:migrate` writes SQL migrations to `apps/backend/prisma/migrations/`. Commit that folder; `prisma:migrate:prod` (`prisma migrate deploy`) applies it in production.
