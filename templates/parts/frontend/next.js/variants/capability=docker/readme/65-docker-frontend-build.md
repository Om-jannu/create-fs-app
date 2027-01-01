<!-- if docker -->
The browser calls the backend at `NEXT_PUBLIC_API_URL`, which is built into the frontend bundle when the image is built. Pass `--build-arg NEXT_PUBLIC_API_URL=<url>` to change it (the default is `http://localhost:3001`, the backend container below):

```bash
docker build -f apps/frontend/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t {{PROJECT_NAME}}-frontend .
```
<!-- end -->
