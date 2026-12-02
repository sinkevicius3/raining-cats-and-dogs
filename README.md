# Raining Cats & Dogs

A pet-adoption and rehoming site with personal and shelter accounts, pet
listings, saved pets, and a community discussion board.

## Run locally

Requirements: Node.js 20+ and Docker Compose.

```sh
cp .env.example .env
npm install
docker compose up -d
npm run seed
npm run dev
```

Open the Vite URL printed in the terminal. The API runs on port `3001` behind
the Vite `/api` proxy. MongoDB, Redis, and ClickHouse ports are bound to
localhost for development.

- Register either a **personal** account or a **shelter** account. Both require
  first/last name, email, password, city, and phone. Shelter accounts also add
  a shelter name, street address, and public phone.
- Signed-in personal accounts can post pets for rehoming; shelter accounts can
  post shelter listings. Their respective contact phone (and shelter address)
  is shown on the pet detail card.
- Signed-in users can create community posts, comment, like posts, and save
  pets. Data is stored in MongoDB; login sessions and public read caches use
  Redis.
- Pet views and favorite actions enter a MongoDB outbox and are delivered to
  ClickHouse. The home-page suggestions rank available pets with the least
  recent engagement. The outbox retries failed analytics writes.
- Swagger UI is available at [http://localhost:3001/api/docs](http://localhost:3001/api/docs).
- The developer-only MongoDB model diagram and collection notes are in
  [docs/mongodb-data-model.md](docs/mongodb-data-model.md), not in the public UI.

To check the TypeScript and production frontend build:

```sh
npm run build
```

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
