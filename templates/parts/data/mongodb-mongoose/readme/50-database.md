<!-- if docker -->
### Start MongoDB

```bash
docker compose up -d mongo
```
<!-- end -->
<!-- if not docker -->
### Database

Point `MONGODB_URI` in `apps/backend/.env` at a MongoDB 9 server that you run yourself. The example URL assumes that server is on `localhost`, with user `mongo`, password `mongo` and authentication database `admin`.
<!-- end -->
