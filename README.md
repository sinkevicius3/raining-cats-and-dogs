# GoodHood — Pet Adoption Platform

GoodHood connects people with pets from shelters and pets offered for rehoming,
plus a community for pet-care questions. The current branch includes a
clickable frontend prototype and a visual MongoDB collection map.

## Run the prototype

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The page uses sample in-memory data: filters,
favorites, pet details, community posts, and replies work in the browser, but
changes do not persist and no API or database is connected yet. The **Data
model** navigation item shows the proposed MongoDB collections and references.

To check the production build:

```sh
npm run build
```

## Proposed stack

- **Client:** React and Vite. Keep the interface focused on browsing, filters,
  pet details, account forms, and community posts.
- **API:** Node.js, TypeScript, and Express.
- **Operational database:** MongoDB, with Mongoose schemas and indexes.
- **Cache and sessions:** Redis.
- **Analytics:** ClickHouse for views, favorites, and other user actions.
- **API documentation:** OpenAPI generated from request/response schemas and
  served with Swagger UI.
- **Data-modeling workflow:** Keep Mongoose schemas as the executable source of
  truth, document relationships here with Mermaid, and use MongoDB Compass to
  inspect collections and sample documents. This fits a document database
  better than forcing the model into a relational-only diagramming tool.

## Architecture

```mermaid
flowchart LR
    Browser[React client] --> API[Express API]
    API --> Mongo[(MongoDB)]
    API --> Redis[(Redis)]
    API --> Outbox[MongoDB analytics outbox]
    Outbox --> Worker[Analytics worker]
    Worker --> CH[(ClickHouse)]
    API -. OpenAPI / Swagger UI .-> Docs[API documentation]
```

MongoDB is the source of truth for accounts, listings, favorites, applications,
and community content. Redis holds short-lived sessions and cached public
responses. User-action events are recorded to a MongoDB outbox and delivered by
a worker to ClickHouse, so a temporary analytics outage does not discard an
otherwise successful user action. ClickHouse powers aggregate reports and
low-attention pet suggestions; it is not used to serve the operational records.

### Main MongoDB collections and relationships

```mermaid
erDiagram
    USER ||--o{ PET_LISTING : owns
    SHELTER ||--o{ PET_LISTING : publishes
    USER ||--o{ FAVORITE : saves
    PET_LISTING ||--o{ FAVORITE : receives
    USER ||--o{ ADOPTION_APPLICATION : submits
    PET_LISTING ||--o{ ADOPTION_APPLICATION : receives
    USER ||--o{ COMMUNITY_POST : writes
    COMMUNITY_POST ||--o{ COMMENT : has
    USER ||--o{ COMMENT : writes
    USER ||--o{ POST_LIKE : gives
    COMMUNITY_POST ||--o{ POST_LIKE : receives
    USER ||--o{ CONVERSATION : participates
    PET_LISTING ||--o{ CONVERSATION : concerns
    CONVERSATION ||--o{ MESSAGE : contains
    USER ||--o{ MESSAGE : sends
    OUTBOX_EVENT }o--|| USER : optionallyReferences
    OUTBOX_EVENT }o--|| PET_LISTING : optionallyReferences
```

Use MongoDB `ObjectId` references for relationships between collections, and
enforce cross-document rules in the API service layer. Embed small, bounded data
that is normally read with its parent (for example, a pet's photo metadata or
an application's status history); keep independently queried or unbounded data
(comments, messages, favorites) in separate collections.

| Collection | Important fields and purpose |
| --- | --- |
| `users` | `firstName`, `lastName`, normalized unique `email`, `passwordHash`, `city`, optional `phone`, `createdAt`, `status`. Never expose `passwordHash`; restrict access to phone numbers. |
| `shelters` | Name, description, address/city, contact details, verification status, and member user IDs/roles. |
| `petListings` | Common listing for both sources: `source` (`shelter` or `user`), optional `shelterId`/`ownerUserId`, name, species, breed, age in months, city/location, description, photos, status, and timestamps. Require exactly the owner reference appropriate to `source`. |
| `favorites` | `userId`, `petId`, `createdAt`; unique compound index on `(userId, petId)` to prevent duplicate favorites. |
| `adoptionApplications` | Applicant, pet, message, status, timestamps, and a bounded status-history array. |
| `communityPosts` | Author, title/body, optional topic/tags, and timestamps. |
| `comments` | Post, author, body, optional `parentCommentId` for replies, and timestamps. |
| `postLikes` | User, post, and timestamp; unique compound index on `(userId, postId)`. |
| `conversations` / `messages` | Participants and optional pet listing on the conversation; messages are separate, paginated documents. |
| `analyticsOutbox` | Event ID, event name, target IDs, event time, payload, delivery state, retry count. A worker retries pending events and marks them delivered only after ClickHouse accepts them. |

Pet photos should be stored in object storage in a production deployment; keep
only URLs and basic metadata in MongoDB. For a course/demo deployment, seeded
image URLs are sufficient.

### Indexes and filtering

- `users`: unique index on normalized `email`.
- `petListings`: compound indexes supporting available listings by
  `(status, source, species, city, ageMonths)` and common sort order.
- `favorites` and `postLikes`: unique compound indexes listed above.
- `comments`: `(postId, createdAt)` for paginated post discussions.
- `messages`: `(conversationId, createdAt)` for paginated conversations.
- `analyticsOutbox`: `(deliveryState, createdAt)` for the worker's pending-event
  scan.

Build pet filters from optional query parameters such as `source`, `species`,
`city`, `minAgeMonths`, `maxAgeMonths`, and `status`. Validate ranges and cap
page size. MongoDB indexes should follow actual query patterns; verify them
with representative data and `explain()` rather than adding every possible
index.

## Redis and ClickHouse

### Redis

- Store authenticated sessions with an HTTP-only, secure-in-production cookie;
  use a session library backed by Redis rather than implementing session
  handling yourself.
- Cache public pet-list responses by a normalized filter/page key, and cache
  the home-page suggestions. Set a short TTL and invalidate relevant keys when
  listings or favorites change.
- Do not cache private profile, message, or application data in shared keys.

### ClickHouse

Record append-only events such as `pet_detail_view`, `favorite_added`,
`favorite_removed`, `application_submitted`, and `community_post_view`. Keep
event identifiers, timestamps, event name, actor ID when known, target type/ID,
and minimal context needed for reports. Avoid copying names, email addresses,
phone numbers, or other unnecessary personal data into analytics.

Useful reports include pet views and favorite counts over time, popular species
and cities, and listing engagement. A proposed home-page rule is to rank active
listings with the fewest recent detail views and favorites (for example, a
30-day window), with older listings first as a tie-breaker. Tune the window and
weighting after testing with sample data. Cache the resulting suggestions in
Redis for a few minutes.

## API outline

Use `/api/v1` as the base path and publish the contract at `/api/docs`.

| Area | Example endpoints |
| --- | --- |
| Accounts | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /users/me` |
| Pet listings | `GET /pets`, `GET /pets/:id`, `POST /pets`, `PATCH /pets/:id` |
| Favorites | `PUT /pets/:id/favorite`, `DELETE /pets/:id/favorite` |
| Adoption | `POST /pets/:id/applications`, `GET /applications/me`, status update for authorized shelter/owner |
| Community | `GET /posts`, `POST /posts`, `GET /posts/:id`, `POST /posts/:id/comments`, like/unlike a post |
| Reports | `GET /analytics/pets/:id`, `GET /analytics/overview` (authorized aggregate data only) |

Generate and serve Swagger UI from the same validated request/response schemas
used by the API (for example, Zod plus `@asteasolutions/zod-to-openapi`) to
reduce documentation drift. Protect write endpoints with authentication and
authorization; only the listing owner or an authorized shelter member should be
able to change a listing.

## Local data services

`compose.yaml` starts MongoDB, Redis, and ClickHouse with persistent named
volumes. Ports bind to localhost and the services are intended for local
development only; production deployments need authentication, network
restrictions, and managed secrets.

```sh
docker compose up -d
docker compose ps
docker compose down
```

The client is a visual prototype. MongoDB, Redis, and ClickHouse services can
be started locally with `docker compose up -d`; the API, authentication, and
database integration remain future steps.
