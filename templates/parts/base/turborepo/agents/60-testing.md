## Testing

- Tests need no database and no running backend: the backend tests swap `apps/backend/src/data` for the in-memory repository.
- Run `{{PACKAGE_MANAGER}} run test` before you finish, and fix failures instead of skipping tests.
- Put backend tests in `apps/backend/test/`, named `<resource>.test.ts`.
