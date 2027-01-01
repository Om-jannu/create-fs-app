### Create the database tables

```bash
{{run backend db:push}}
```

`db:push` applies the schema in `apps/backend/src/data/schema.ts` to the database. For versioned SQL migrations use `db:generate` and `db:migrate` instead.
