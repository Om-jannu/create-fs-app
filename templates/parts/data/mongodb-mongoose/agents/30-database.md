## Database (MongoDB, Mongoose)

The connection string is `MONGODB_URI` in `apps/backend/.env`. There are no migrations: collections are created on first use. The backend connects in the background, so it starts even when MongoDB is down.

<!-- if docker -->
Start the database with Docker Compose: `docker compose up -d mongo`.
<!-- end -->
<!-- if not docker -->
A MongoDB 9 server must be running; point `MONGODB_URI` at it.
<!-- end -->
