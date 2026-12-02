# MongoDB data model

This is the developer-facing model reference; it is intentionally not part of
the public application navigation. Mongoose schemas in `server/models.ts` are
the executable source of truth.

```mermaid
erDiagram
    USER ||--o| SHELTER : owns
    USER ||--o{ PET_LISTING : creates
    SHELTER o|--o{ PET_LISTING : publishes
    USER ||--o{ FAVORITE : saves
    PET_LISTING ||--o{ FAVORITE : receives
    USER ||--o{ COMMUNITY_POST : writes
    COMMUNITY_POST ||--o{ COMMENT : has
    USER ||--o{ COMMENT : writes
    COMMUNITY_POST ||--o{ POST_LIKE : receives
    USER ||--o{ POST_LIKE : gives
    ANALYTICS_OUTBOX }o--|| PET_LISTING : optionallyTracks

    USER {
        ObjectId _id
        string accountType "personal or shelter"
        string firstName "required for personal accounts"
        string lastName "required for personal accounts"
        string email "unique, lowercase"
        string passwordHash "never returned by API"
        string city
        string phone "required"
    }
    SHELTER {
        ObjectId _id
        ObjectId ownerUserId "unique reference to USER"
        string name
        string address
        string city
        string phone
        string description
    }
    PET_LISTING {
        ObjectId _id
        ObjectId creatorId
        ObjectId shelterId "only for shelter listings"
        string source "shelter or gift"
        string name
        string species
        string breed
        number ageMonths
        string city
        string description
        array photos "one to ten photo URLs"
        string status "available or taken"
        date takenAt "expiry starts when taken"
    }
    FAVORITE {
        ObjectId userId
        ObjectId petId
        date createdAt
    }
    COMMUNITY_POST {
        ObjectId _id
        ObjectId authorId "null after account deletion"
        string authorDisplayName "deleted_user after account deletion"
        string title
        string body
        date createdAt
    }
    COMMENT {
        ObjectId _id
        ObjectId postId
        ObjectId authorId "null after account deletion"
        string authorDisplayName "deleted_user after account deletion"
        string body
        date createdAt
    }
    POST_LIKE {
        ObjectId postId
        ObjectId userId
        date createdAt
    }
    ANALYTICS_OUTBOX {
        string eventId
        string eventType
        string actorId
        string petId
        date occurredAt
        date deliveredAt
        number attempts
    }
```

## Modeling decisions

- Every account has email, password hash, city, and a required phone number.
  Personal accounts require first/last names; shelters use their shelter
  profile name instead. `accountType` controls which listings it may create.
- A shelter account owns one `shelters` document. Shelter contact phone and
  street address live on that document; there is no `memberIds` array.
- A `petListings` document is a shelter listing or a user's gift/rehoming
  listing. Both reference their creator; shelter listings additionally
  reference the shelter profile.
- Favorite and post-like uniqueness is enforced with compound indexes:
  `(userId, petId)` and `(postId, userId)`.
- Community comments and analytics outbox events are separate, growing
  collections. Pet photos are stored as URLs; uploaded development images live
  in the local, Git-ignored `uploads/` directory.
- Marking a pet taken hides it from public listings immediately. A worker
  removes the listing and its uploaded photos 24 hours after `takenAt`.
- Deleting an account removes its profile, shelter, pets, favorites, likes, and
  analytics identity. Authored posts and comments remain with `authorId: null`
  and `authorDisplayName: "deleted_user"`.
- The MongoDB outbox worker forwards event IDs to ClickHouse. ClickHouse
  replaces duplicate event IDs after retries and is used for aggregate
  engagement reports, not operational pet/account records.

For a graphical collection view, open the running MongoDB service in MongoDB
Compass using `mongodb://127.0.0.1:27017`.
