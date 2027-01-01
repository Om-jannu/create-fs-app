## Where things are

- `apps/backend`: the REST API (`GET /health` and a `/users` CRUD resource)
- `apps/frontend`: the web app
- `apps/backend/src/users/user.repository.ts`: the `UserRepository` contract (`list`, `get`, `create`, `update`, `remove`, and the `NotFoundError` and `ConflictError` it throws). Routes use only this interface, never the database client.
- `apps/backend/test/support/in-memory-user-repository.ts`: the in-memory `UserRepository` the tests use
- `apps/backend/.env.example`: the backend's environment variables. Real values go in `apps/backend/.env`, which git ignores; never commit it.
