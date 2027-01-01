<!-- if docker -->
`.dockerignore` keeps `.env` files out of the images. The backend reads its settings at run time from `apps/backend/.env` (copy it from `.env.example` first). The runtime images hold production dependencies only: the backend image has the backend's `dependencies` and its compiled `dist/` (with yarn 1, the production dependencies of every workspace).
<!-- end -->
