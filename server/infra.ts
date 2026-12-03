import { createClient as createClickHouseClient, type ClickHouseClient } from "@clickhouse/client";
import { createClient as createRedisClient } from "redis";
import mongoose from "mongoose";
import {
  AnalyticsOutbox,
  Comment,
  CommunityPost,
  Favorite,
  PetListing,
  PostLike,
  Shelter,
  User,
} from "./models";

export const redis = createRedisClient({
  url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
});

redis.on("error", (error) => console.error("Redis connection error:", error));

let clickhouse: ClickHouseClient | undefined;
let petPhotoBucket: mongoose.mongo.GridFSBucket | undefined;
export const getClickHouse = () => {
  if (!clickhouse) throw new Error("ClickHouse is not connected.");
  return clickhouse;
};

export const getPetPhotoBucket = () => {
  if (!petPhotoBucket) throw new Error("MongoDB photo storage is not connected.");
  return petPhotoBucket;
};

export async function connectInfrastructure() {
  const database = process.env.CLICKHOUSE_DATABASE ?? "raining_cats_and_dogs";
  if (!/^[a-zA-Z0-9_]+$/.test(database)) {
    throw new Error("CLICKHOUSE_DATABASE may contain only letters, numbers, and underscores");
  }

  await mongoose.connect(
    process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/raining_cats_and_dogs",
  );
  const mongoDatabase = mongoose.connection.db;
  if (!mongoDatabase) throw new Error("MongoDB connection did not provide a database.");
  petPhotoBucket = new mongoose.mongo.GridFSBucket(mongoDatabase, { bucketName: "petPhotos" });
  await Promise.all([
    User.init(),
    Shelter.init(),
    PetListing.init(),
    Favorite.init(),
    CommunityPost.init(),
    Comment.init(),
    PostLike.init(),
    AnalyticsOutbox.init(),
  ]);
  const petsCollection = mongoose.connection.collection("petlistings");
  const legacyPets = await petsCollection
    .find({ photos: { $exists: false } }, { projection: { imageUrl: 1 } })
    .toArray();
  await Promise.all(
    legacyPets.map((pet) => {
      const photo = typeof pet.imageUrl === "string" ? pet.imageUrl : "";
      return petsCollection.updateOne(
        { _id: pet._id },
        { $set: { photos: photo ? [photo] : [] }, $unset: { imageUrl: 1 } },
      );
    }),
  );
  await redis.connect();

  const clickhouseConfig = {
    url: process.env.CLICKHOUSE_URL ?? "http://127.0.0.1:8123",
    username: process.env.CLICKHOUSE_USER ?? "rcd_app",
    password: process.env.CLICKHOUSE_PASSWORD ?? "local-dev-only-change-me",
  };
  const bootstrapClient = createClickHouseClient(clickhouseConfig);
  try {
    await bootstrapClient.command({ query: `CREATE DATABASE IF NOT EXISTS ${database}` });
  } finally {
    await bootstrapClient.close();
  }

  clickhouse = createClickHouseClient({ ...clickhouseConfig, database });
  await clickhouse.command({
    query: `CREATE TABLE IF NOT EXISTS pet_events (
      eventId String,
      occurredAt DateTime64(3, 'UTC'),
      eventType LowCardinality(String),
      actorId String,
      petId String
    ) ENGINE = ReplacingMergeTree ORDER BY eventId`,
  });
}

export async function closeInfrastructure() {
  if (clickhouse) {
    await clickhouse.close();
    clickhouse = undefined;
  }
  if (redis.isOpen) await redis.quit();
  petPhotoBucket = undefined;
  await mongoose.disconnect();
}
