<!-- if docker -->
The backend image includes the Prisma CLI and `apps/backend/prisma/migrations`, so it can apply the migrations you created with `prisma:migrate` (create them before building the image):

```bash
docker run --rm --add-host=host.docker.internal:host-gateway --env-file apps/backend/.env -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5432/{{PROJECT_NAME}}?schema=public" {{PROJECT_NAME}}-backend npx prisma migrate deploy
```
<!-- end -->
