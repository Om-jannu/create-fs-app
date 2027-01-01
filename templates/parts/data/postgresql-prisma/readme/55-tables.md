### Create the database tables
```bash
{{run backend prisma:migrate}}
```
`prisma:migrate` emits the contract from `schema.prisma`, plans a migration from your changes and applies it. The migrations are written to `apps/backend/migrations/`. Commit that folder; `prisma:migrate:prod` (`prisma db migrate`) applies it in production.
