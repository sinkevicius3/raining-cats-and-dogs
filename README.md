# Raining Cats & Dogs

A pet-adoption and rehoming site with personal and shelter accounts, pet
listings, saved pets, and a community discussion board.

## Run locally

Requirements: Node.js 20+ and Docker Compose.

```sh
cp .env.example .env
npm install
docker compose up -d
npm run seed:demo
npm run dev
```

Open the Vite URL printed in the terminal. The API runs on port `3001` behind
the Vite `/api` proxy. MongoDB, Redis, and ClickHouse ports are bound to
localhost for development.

- Register either a **personal** account or a **shelter** account. Personal
  accounts require first/last name; shelter accounts use their shelter name
  instead. Both account types require email, password, city, and phone.
- Signed-in personal accounts can post pets for rehoming; shelter accounts can
  post shelter listings. Their respective contact phone (and shelter address)
  is shown on the pet detail card. Listings accept up to ten photos by URL or
  device upload (JPG, PNG, or WebP, up to 5 MB each). Uploaded image bytes are
  stored in MongoDB GridFS and linked to the pet listing; external photo URLs
  remain URLs. Existing local uploads are migrated to GridFS at API startup
  when their files are available.
- The account dashboard lets users edit credentials, review their listings and
  saved pets, mark a listing adopted (it is removed after 24 hours), and delete
  their account. Account deletion removes account data and listings; community
  posts and comments remain attributed to `deleted_user`.
- The account dashboard shows all signed-in users a platform-wide summary of
  pet detail views, favorite additions, and listings marked adopted in the
  last 30 days. Adoption events are recorded when a listing is marked adopted
  or returned to available; the report only exposes aggregate totals.
- Signed-in users can create community posts, comment, like posts, and save
  pets. Authors can delete their own posts and comments. Data is stored in
  MongoDB; login sessions and public read caches use Redis.
- Pet views, favorite actions, and adoption marks enter a MongoDB outbox and
  are delivered to ClickHouse. The home-page suggestions rank available pets
  with the least recent engagement. The outbox retries failed analytics writes.
- Swagger UI is available at [http://localhost:3001/api/docs](http://localhost:3001/api/docs).
- The developer-only MongoDB model diagram and collection notes are in
  [docs/mongodb-data-model.md](docs/mongodb-data-model.md), not in the public UI.
- Pet age is entered and filtered with separate year and month selectors.
- Pet browsing uses 16 listings per page and community uses four posts per
  page. On first access, Redis preloads up to the first four pages for the
  current filters and user context. These short-lived cache entries are written
  one at a time; if Redis rejects a write, preloading stops and the API still
  serves the database response.

`npm run seed:demo` **replaces all Raining Cats & Dogs application data** in the
local MongoDB database and ClickHouse event table. It also clears this app's
Redis cache/session keys and removes uploaded photos from GridFS and any legacy
`uploads/` files associated with existing listings. It seeds 10 demo accounts,
100 shelter pets, 100 rehoming pets, and 50 community posts, with comments,
likes, saved pets, and engagement events.
The photo URLs use real Unsplash and Pexels pet photos. Use this only when
resetting local development data.

Demo sign-in: `person1@example.test` or `shelter1@example.test`, password
`demo-password-123`. Other demo accounts follow the same `personN` and
`shelterN` pattern.

To check the TypeScript and production frontend build:

```sh
npm run build
```

## What each database does

- **MongoDB** stores accounts, shelter profiles, pet listings, uploaded photo
  bytes in GridFS, favorites, community posts/comments/likes, and the analytics
  outbox.
- **Redis** stores HTTP-only login sessions and short-lived caches for public
  pet and community responses.
- **ClickHouse** stores pet-view/favorite/adoption events and supplies
  engagement counts for home-page recommendations and the account dashboard.
  A pet detail open counts as one view; a favorite counts as three engagement
  points. The four lowest-scoring available pets are suggested.

Check each local service independently:

```sh
docker compose exec mongo mongosh raining_cats_and_dogs --quiet --eval 'db.runCommand({ ping: 1 })'
docker compose exec redis redis-cli PING
docker compose exec clickhouse clickhouse-client --user rcd_app --password local-dev-only-change-me --query 'SELECT 1'
```

The ClickHouse command uses the example development password; if you changed
`CLICKHOUSE_PASSWORD` in `.env`, use that value instead. To check the whole API
connection set, open [http://localhost:3001/api/health](http://localhost:3001/api/health).

To stop local data services, use `docker compose down`. Named volumes preserve
data; use `docker compose down -v` only when intentionally clearing local
database contents.

## Stack

- React, Vite, TypeScript
- Express API with Mongoose schemas and Swagger/OpenAPI
- MongoDB for accounts, shelters, pet listings, favorites, posts, comments, and
  analytics outbox
- Redis for HTTP-only session storage and short-lived public-response caching
- ClickHouse for deduplicated pet engagement events and recommendations
