## Database (SQLite, Drizzle)

No setup step: `DATABASE_URL` defaults to `file:./dev.db`, and the backend applies the SQL migrations in `apps/backend/drizzle` when it starts.

```bash
{{run backend db:generate}}  # after editing src/data/schema.ts: generate a SQL migration, then restart the backend
{{run backend db:migrate}}   # apply the SQL migrations with Drizzle Kit
{{run backend db:studio}}    # browse the data
```
