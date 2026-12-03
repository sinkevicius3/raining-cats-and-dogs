# MongoDB data model

This is the developer-facing model reference; it is intentionally not part of
the public application navigation. Mongoose schemas in `server/models.ts` are
the executable source of truth.

Rendered diagram: [mongodb-data-model.png](./mongodb-data-model.png).

```mermaid
erDiagram
    USER ||--o| SHELTER : manages_profile
    USER ||--o{ PET_LISTING : creates
    SHELTER o|--o{ PET_LISTING : publishes
    PET_LISTING o|--o{ PET_PHOTO_FILE : has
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
        array photos "external URLs or GridFS photo API paths"
        string status "available or taken"
        date takenAt "expiry starts when taken"
    }
    PET_PHOTO_FILE {
        ObjectId _id "GridFS file ID"
        string filename
        number length
        date uploadDate
        string metadata.ownerId
        string metadata.petId "set when attached to a listing"
        string metadata.contentType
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

- `User` is the universal account model for both personal users and shelters.
  `accountType` distinguishes them and controls which listings they may create.
  Personal accounts require first/last names; shelter accounts use their
  associated shelter profile name instead.
- A shelter-type user has one associated `shelters` profile. Its
  `ownerUserId` references the universal user account that manages that
  profile; this is an application relationship, not a claim of legal
  ownership of the shelter organization. Shelter contact phone and street
  address live on the profile; there is no `memberIds` array.
- A `petListings` document is a shelter listing or a user's gift/rehoming
  listing. Both reference their creator; shelter listings additionally
  reference the shelter profile.
- Favorite and post-like uniqueness is enforced with compound indexes:
  `(userId, petId)` and `(postId, userId)`.
- Community comments and analytics outbox events are separate, growing
  collections. User-provided photo URLs remain URLs. Uploaded image bytes are
  stored in the `petPhotos` GridFS bucket (`petPhotos.files` and
  `petPhotos.chunks`); each `PET_LISTING.photos` array contains a photo API path
  that refers to its GridFS file ID. GridFS keeps each image outside the pet
  document, avoiding MongoDB's 16 MB document limit. New uploads not attached
  to a listing expire after 24 hours.
- At startup, existing `/uploads/...` files are migrated into GridFS when the
  local file is available. The old static path remains available as a fallback
  for legacy files that could not be migrated.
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
