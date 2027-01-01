<!-- if docker -->
## Docker images

`docker-compose.yml` runs only the database. The frontend and backend each have a Dockerfile that builds from the project root. Run `{{PACKAGE_MANAGER}} install` first: the images install from the lockfile it writes.

```bash
docker build -f apps/backend/Dockerfile -t {{PROJECT_NAME}}-backend .
docker build -f apps/frontend/Dockerfile -t {{PROJECT_NAME}}-frontend .
```
<!-- end -->
