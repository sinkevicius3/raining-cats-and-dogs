import "dotenv/config";
import { randomUUID, createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import bcrypt from "bcryptjs";
import { RedisStore } from "connect-redis";
import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import session from "express-session";
import multer from "multer";
import mongoose, { isValidObjectId, type Types } from "mongoose";
import swaggerUi from "swagger-ui-express";
import { z, ZodError } from "zod";
import { closeInfrastructure, connectInfrastructure, getClickHouse, getPetPhotoBucket, redis } from "./infra";
import {
  AnalyticsOutbox,
  Comment,
  CommunityPost,
  Favorite,
  PetListing,
  PostLike,
  Shelter,
  User,
  type PetListingRecord,
} from "./models";
import { openApiSpec } from "./openapi";

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

const app = express();
const port = Number(process.env.PORT ?? 3001);
const uploadDirectory = path.resolve(process.env.UPLOAD_DIR ?? "uploads");
const sessionSecret = process.env.SESSION_SECRET ?? "local-only-change-before-deploy";
const sessionStore = new RedisStore({ client: redis, prefix: "rcd:session:" });
const imageExtensions: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

class UploadValidationError extends Error {}

app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));
app.use(
  session({
    store: sessionStore,
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  }),
);
app.use("/uploads", express.static(uploadDirectory, { maxAge: "1d" }));

const imageUpload = multer({
  storage: {
    _handleFile(req, file, callback) {
      try {
        const extension = imageExtensions[file.mimetype];
        if (!extension) {
          callback(new UploadValidationError("Upload JPG, PNG, or WebP images only."));
          return;
        }
        const id = new mongoose.Types.ObjectId();
        const uploadStream = getPetPhotoBucket().openUploadStream(`${id.toHexString()}${extension}`, {
          id,
          metadata: {
            ownerId: req.session.userId,
            petId: null,
            contentType: file.mimetype,
          },
        });
        void pipeline(file.stream, uploadStream).then(
          () => callback(null, { filename: id.toHexString() }),
          (error: unknown) =>
            callback(error instanceof Error ? error : new Error("Could not store photo in MongoDB.")),
        );
      } catch (error) {
        callback(error instanceof Error ? error : new Error("Could not store photo in MongoDB."));
      }
    },
    _removeFile(_req, file, callback) {
      if (!file.filename || !isValidObjectId(file.filename)) {
        callback(null);
        return;
      }
      void deletePetPhotoFiles([`/api/pet-photos/${file.filename}`]).then(
        () => callback(null),
        (error: unknown) =>
          callback(error instanceof Error ? error : new Error("Could not remove uploaded photo.")),
      );
    },
  },
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, callback) => {
    if (!imageExtensions[file.mimetype]) {
      callback(new UploadValidationError("Upload JPG, PNG, or WebP images only."));
      return;
    }
    callback(null, true);
  },
});

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
const route = (handler: AsyncHandler): RequestHandler => (req, res, next) => {
  void handler(req, res, next).catch(next);
};

const requireAuth: RequestHandler = (req, res, next) => {
  if (!req.session.userId) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }
  void User.exists({ _id: req.session.userId })
    .then((exists) => {
      if (exists) {
        next();
        return;
      }
      req.session.destroy((error) => {
        if (error) {
          next(error);
          return;
        }
        res.clearCookie("connect.sid");
        res.status(401).json({ error: "This account no longer exists. Please sign in again." });
      });
    })
    .catch(next);
};

const registrationSchema = z
  .object({
    accountType: z.enum(["personal", "shelter"]),
    firstName: z.string().trim().max(80).optional(),
    lastName: z.string().trim().max(80).optional(),
    email: z.string().trim().email().max(254),
    password: z.string().min(8).max(100),
    city: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(5).max(40),
    shelterName: z.string().trim().max(140).optional(),
    shelterAddress: z.string().trim().max(240).optional(),
    shelterPhone: z.string().trim().max(40).optional(),
  })
  .superRefine((value, context) => {
    if (value.accountType === "personal") {
      for (const [field, label] of [
        ["firstName", "First name"],
        ["lastName", "Last name"],
      ] as const) {
        if (!value[field]) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${label} is required for personal accounts.`,
          });
        }
      }
    }
    if (value.accountType === "shelter") {
      for (const [field, label] of [
        ["shelterName", "Shelter name"],
        ["shelterAddress", "Shelter address"],
        ["shelterPhone", "Shelter phone"],
      ] as const) {
        if (!value[field]) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${label} is required for shelter accounts.`,
          });
        }
      }
    }
  });

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const petSchema = z.object({
  name: z.string().trim().min(1).max(80),
  species: z.enum(["Dog", "Cat", "Rabbit", "Other"]),
  breed: z.string().trim().min(1).max(100),
  ageMonths: z.number().int().min(0).max(1200),
  city: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(2400),
  photos: z
    .array(
      z.string().trim().min(1).max(2000).refine((value) => {
        if (/^\/uploads\/[0-9a-f-]+\.(?:jpg|png|webp)$/i.test(value)) return true;
        if (/^\/api\/pet-photos\/[0-9a-f]{24}$/i.test(value)) return true;
        try {
          return ["http:", "https:"].includes(new URL(value).protocol);
        } catch {
          return false;
        }
      }, "Each photo must be an HTTP(S) URL or an uploaded photo."),
    )
    .min(1)
    .max(10),
});

const profileSchema = z
  .object({
    firstName: z.string().trim().max(80).optional(),
    lastName: z.string().trim().max(80).optional(),
    email: z.string().trim().email().max(254),
    city: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(5).max(40),
    shelterName: z.string().trim().max(140).optional(),
    shelterAddress: z.string().trim().max(240).optional(),
    shelterPhone: z.string().trim().max(40).optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().min(8).max(100).optional(),
  })
  .superRefine((value, context) => {
    if (Boolean(value.currentPassword) !== Boolean(value.newPassword)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: "Enter both your current and new password to change it.",
      });
    }
  });

const petStatusSchema = z.object({
  status: z.enum(["available", "taken"]),
});

const postSchema = z.object({
  title: z.string().trim().min(1).max(180),
  body: z.string().trim().min(1).max(4000),
});

const commentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

const listQuerySchema = z.object({
  source: z.enum(["shelter", "gift"]).optional(),
  species: z.enum(["Dog", "Cat", "Rabbit", "Other"]).optional(),
  city: z.string().trim().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  minAgeMonths: z.coerce.number().int().min(0).max(1200).optional(),
  maxAgeMonths: z.coerce.number().int().min(0).max(1200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(16),
});

const communityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(20).default(4),
});

type PetRecord = PetListingRecord & {
  creatorId: Types.ObjectId;
  shelterId?: Types.ObjectId;
  source: "shelter" | "gift";
  name: string;
  species: "Dog" | "Cat" | "Rabbit" | "Other";
  breed: string;
  ageMonths: number;
  city: string;
  description: string;
  photos: string[];
  status: "available" | "taken";
  takenAt: Date | null;
};

type PublicContact = {
  name: string;
  phone: string;
  address: string;
  type: "shelter" | "personal";
};

type PetDto = Omit<PetRecord, "_id" | "creatorId" | "shelterId" | "updatedAt"> & {
  id: string;
  source: "shelter" | "gift";
  contact: PublicContact;
};

function getAccountName(user: {
  accountType: "personal" | "shelter";
  firstName: string;
  lastName: string;
}) {
  return user.accountType === "shelter"
    ? "Shelter"
    : `${user.firstName} ${user.lastName}`.trim() || "Community member";
}

async function getDisplayName(user: {
  _id: Types.ObjectId;
  accountType: "personal" | "shelter";
  firstName: string;
  lastName: string;
}) {
  if (user.accountType === "personal") return getAccountName(user);
  const shelter = await Shelter.findOne({ ownerUserId: user._id }).select("name").lean();
  return shelter?.name ?? "Shelter";
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function publicUser(user: {
  _id: Types.ObjectId;
  accountType: "personal" | "shelter";
  firstName: string;
  lastName: string;
  email: string;
  city: string;
  phone: string;
}) {
  return {
    id: String(user._id),
    accountType: user.accountType,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    city: user.city,
    phone: user.phone,
  };
}

async function getAccount(userId: string) {
  const user = await User.findById(userId);
  if (!user) return null;
  const shelter = user.accountType === "shelter" ? await Shelter.findOne({ ownerUserId: user._id }) : null;
  return {
    ...publicUser(user),
    shelter: shelter
      ? {
          name: shelter.name,
          address: shelter.address,
          city: shelter.city,
          phone: shelter.phone,
        }
      : null,
  };
}

async function readCache<T>(key: string): Promise<T | null> {
  try {
    const value = await redis.get(key);
    return value ? (JSON.parse(value) as T) : null;
  } catch (error) {
    console.error(`Redis cache read failed for ${key}:`, error);
    return null;
  }
}

async function writeCache(key: string, value: unknown, seconds: number) {
  try {
    await redis.setEx(key, seconds, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Redis cache write failed for ${key}:`, error);
    return false;
  }
}

const cacheWarmups = new Map<string, Promise<void>>();

function warmFirstPages<T>(
  groupKey: string,
  totalPages: number,
  cacheKeyForPage: (page: number) => string,
  loadPage: (page: number) => Promise<T>,
  ttlSeconds: number,
) {
  const pageCount = Math.min(totalPages, 4);
  if (pageCount < 2 || cacheWarmups.has(groupKey)) return;

  const warmup = (async () => {
    for (let page = 1; page <= pageCount; page += 1) {
      const cacheKey = cacheKeyForPage(page);
      if (await readCache<T>(cacheKey)) continue;
      const response = await loadPage(page);
      if (!(await writeCache(cacheKey, response, ttlSeconds))) break;
    }
  })();
  cacheWarmups.set(groupKey, warmup);
  void warmup.then(
    () => {
      if (cacheWarmups.get(groupKey) === warmup) cacheWarmups.delete(groupKey);
    },
    (error) => {
      console.error(`Redis cache warmup failed for ${groupKey}:`, error);
      if (cacheWarmups.get(groupKey) === warmup) cacheWarmups.delete(groupKey);
    },
  );
}

async function cacheVersion(key: string) {
  try {
    return (await redis.get(key)) ?? "0";
  } catch (error) {
    console.error(`Redis cache version read failed for ${key}:`, error);
    return "bypass";
  }
}

async function invalidatePublicCaches() {
  try {
    await Promise.all([
      redis.incr("cache:version:pets"),
      redis.incr("cache:version:community"),
      redis.del("cache:suggestions"),
    ]);
  } catch (error) {
    console.error("Redis cache invalidation failed:", error);
  }
}

async function presentPets(records: PetRecord[]): Promise<PetDto[]> {
  const creatorIds = [...new Set(records.map((record) => String(record.creatorId)))];
  const shelterIds = [...new Set(records.flatMap((record) => (record.shelterId ? [String(record.shelterId)] : [])))];
  const [users, shelters] = await Promise.all([
    User.find({ _id: { $in: creatorIds } }).select("firstName lastName phone").lean(),
    Shelter.find({ _id: { $in: shelterIds } }).select("name address phone").lean(),
  ]);
  const userById = new Map(users.map((user) => [String(user._id), user]));
  const shelterById = new Map(shelters.map((shelter) => [String(shelter._id), shelter]));

  return records.map((record) => {
    const owner = userById.get(String(record.creatorId));
    const shelter = record.shelterId ? shelterById.get(String(record.shelterId)) : undefined;
    const contact: PublicContact =
      record.source === "shelter" && shelter
        ? { name: shelter.name, phone: shelter.phone, address: shelter.address, type: "shelter" }
        : {
            name: owner ? `${owner.firstName} ${owner.lastName}` : "Pet owner",
            phone: owner?.phone ?? "",
            address: "",
            type: "personal",
          };
    return {
      id: String(record._id),
      source: record.source,
      name: record.name,
      species: record.species,
      breed: record.breed,
      ageMonths: record.ageMonths,
      city: record.city,
      description: record.description,
      photos: record.photos,
      status: record.status,
      takenAt: record.takenAt,
      createdAt: record.createdAt,
      contact,
    };
  });
}

async function deletePetPhotoFiles(photos: string[]) {
  const ids = [
    ...new Set(
      photos.flatMap((photo) => {
        const match = /^\/api\/pet-photos\/([0-9a-f]{24})$/i.exec(photo);
        return match ? [match[1]] : [];
      }),
    ),
  ].map((id) => new mongoose.Types.ObjectId(id));
  if (!ids.length) return;

  const files = mongoose.connection.collection("petPhotos.files");
  const chunks = mongoose.connection.collection("petPhotos.chunks");
  await Promise.all(
    ids.map(async (id) => {
      await files.deleteOne({ _id: id });
      await chunks.deleteMany({ files_id: id });
    }),
  );
}

async function deletePetPhotos(photos: string[]) {
  const filenames = photos
    .filter((photo) => photo.startsWith("/uploads/"))
    .map((photo) => photo.slice("/uploads/".length))
    .filter((filename) => /^[0-9a-f-]+\.(?:jpg|png|webp)$/i.test(filename));
  await Promise.all([
    ...filenames.map((filename) =>
      unlink(path.join(uploadDirectory, filename)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      }),
    ),
    deletePetPhotoFiles(photos),
  ]);
}

async function migrateLegacyPetPhotos() {
  const records = await PetListing.find({ photos: /^\/uploads\// }).lean<PetRecord[]>();
  const bucket = getPetPhotoBucket();

  for (const record of records) {
    const migratedPhotos = [...record.photos];
    const migratedPaths: string[] = [];
    const sourcePaths: string[] = [];

    for (const [index, photo] of record.photos.entries()) {
      const match = /^\/uploads\/([0-9a-f-]+\.(?:jpg|png|webp))$/i.exec(photo);
      if (!match) continue;

      const filename = match[1];
      const extension = path.extname(filename).toLowerCase();
      const contentType = Object.keys(imageExtensions).find((type) => imageExtensions[type] === extension);
      if (!contentType) continue;

      const id = new mongoose.Types.ObjectId();
      const gridFsPath = `/api/pet-photos/${id.toHexString()}`;
      const uploadStream = bucket.openUploadStream(`${id.toHexString()}${extension}`, {
        id,
        metadata: { ownerId: String(record.creatorId), petId: String(record._id), contentType },
      });

      try {
        await pipeline(createReadStream(path.join(uploadDirectory, filename)), uploadStream);
        migratedPhotos[index] = gridFsPath;
        migratedPaths.push(gridFsPath);
        sourcePaths.push(filename);
      } catch (error) {
        console.error(`Could not migrate ${photo} for pet listing ${record._id}:`, error);
      }
    }

    if (!migratedPaths.length) continue;
    const result = await PetListing.updateOne(
      { _id: record._id, photos: record.photos },
      { $set: { photos: migratedPhotos } },
    ).catch(async (error: unknown) => {
      await deletePetPhotoFiles(migratedPaths);
      throw error;
    });
    if (result.modifiedCount !== 1) {
      await deletePetPhotoFiles(migratedPaths);
      console.warn(`Skipped photo migration because pet listing ${record._id} changed.`);
      continue;
    }

    await Promise.all(
      sourcePaths.map((filename) =>
        unlink(path.join(uploadDirectory, filename)).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error;
        }),
      ),
    );
  }
}

async function removePetListings(records: PetRecord[]) {
  if (!records.length) return;
  const petIds = records.map((record) => record._id);
  await Promise.all([
    Favorite.deleteMany({ petId: { $in: petIds } }),
    AnalyticsOutbox.deleteMany({
      petId: { $in: petIds.map(String) },
      eventType: { $nin: ["pet_adopted", "pet_unadopted"] },
    }),
    deletePetPhotos(records.flatMap((record) => record.photos)),
    getClickHouse().command({
      query: "ALTER TABLE pet_events DELETE WHERE petId IN {petIds:Array(String)} AND eventType NOT IN ('pet_adopted', 'pet_unadopted')",
      query_params: { petIds: petIds.map(String) },
    }),
  ]);
  await PetListing.deleteMany({ _id: { $in: petIds } });
  await invalidatePublicCaches();
}

function getPetPhotoId(photo: string) {
  const match = /^\/api\/pet-photos\/([0-9a-f]{24})$/i.exec(photo);
  return match ? new mongoose.Types.ObjectId(match[1]) : null;
}

async function rollbackPetPhotoAttachment(petId: Types.ObjectId) {
  const petIdString = String(petId);
  await Promise.all([
    mongoose.connection.collection("petPhotos.files").updateMany(
      { "metadata.petId": petIdString },
      { $set: { "metadata.petId": null } },
    ),
    PetListing.deleteOne({ _id: petId }),
  ]);
}

async function attachUploadedPetPhotos(
  petId: Types.ObjectId,
  ownerId: string,
  photoIds: Types.ObjectId[],
) {
  if (!photoIds.length) return true;
  const petIdString = String(petId);
  let attached = false;

  try {
    const result = await mongoose.connection.collection("petPhotos.files").updateMany(
      {
        _id: { $in: photoIds },
        "metadata.ownerId": ownerId,
        "metadata.petId": null,
      },
      { $set: { "metadata.petId": petIdString } },
    );
    attached = result.modifiedCount === photoIds.length;
  } catch (error) {
    await rollbackPetPhotoAttachment(petId);
    throw error;
  }

  if (!attached) await rollbackPetPhotoAttachment(petId);
  return attached;
}

async function expireTakenPets() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const expired = await PetListing.find({ status: "taken", takenAt: { $lte: cutoff } })
    .lean<PetRecord[]>();
  await removePetListings(expired);
}

async function expirePendingPetPhotoUploads() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const bucket = getPetPhotoBucket();
  const expired = await bucket
    .find({ "metadata.petId": null, uploadDate: { $lte: cutoff } })
    .toArray();
  await Promise.all(expired.map((file) => bucket.delete(file._id)));
}

let flushingAnalytics = false;

async function flushAnalytics() {
  if (flushingAnalytics) return;
  flushingAnalytics = true;
  try {
    const pending = await AnalyticsOutbox.find({
      deliveredAt: null,
      nextAttemptAt: { $lte: new Date() },
    })
      .sort({ createdAt: 1 })
      .limit(100);

    for (const event of pending) {
      try {
        await getClickHouse().insert({
          table: "pet_events",
          values: [
            {
              eventId: event.eventId,
              occurredAt: event.occurredAt.toISOString().replace("T", " ").replace("Z", ""),
              eventType: event.eventType,
              actorId: event.actorId,
              petId: event.petId,
            },
          ],
          format: "JSONEachRow",
        });
        await event.updateOne({ $set: { deliveredAt: new Date(), lastError: "" } });
      } catch (error) {
        const attempts = event.attempts + 1;
        const retryDelay = Math.min(60_000, 1000 * 2 ** Math.min(attempts, 6));
        await event.updateOne({
          $set: {
            attempts,
            nextAttemptAt: new Date(Date.now() + retryDelay),
            lastError: errorMessage(error).slice(0, 1000),
          },
        });
        console.error(`ClickHouse delivery failed for event ${event.eventId}:`, error);
      }
    }
  } finally {
    flushingAnalytics = false;
  }
}

async function queueAnalytics(eventType: string, actorId = "", petId = "") {
  try {
    await AnalyticsOutbox.create({
      eventId: randomUUID(),
      eventType,
      actorId,
      petId,
      occurredAt: new Date(),
    });
    void flushAnalytics().catch((error) => console.error("Analytics outbox processing failed:", error));
  } catch (error) {
    console.error(`Could not queue analytics event "${eventType}":`, error);
  }
}

app.get(
  "/api/health",
  route(async (_req, res) => {
    const checks = {
      mongodb: mongoose.connection.readyState === 1,
      redis: false,
      clickhouse: false,
    };
    try {
      checks.redis = (await redis.ping()) === "PONG";
    } catch (error) {
      console.error("Redis health check failed:", error);
    }
    try {
      const result = await getClickHouse().query({ query: "SELECT 1" });
      await result.json();
      checks.clickhouse = true;
    } catch (error) {
      console.error("ClickHouse health check failed:", error);
    }
    const ready = Object.values(checks).every(Boolean);
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "degraded", checks });
  }),
);

app.get("/api/openapi.json", (_req, res) => res.json(openApiSpec));
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

app.post(
  "/api/auth/register",
  route(async (req, res) => {
    const input = registrationSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await User.create({
      accountType: input.accountType,
      firstName: input.firstName ?? "",
      lastName: input.lastName ?? "",
      email: input.email.toLowerCase(),
      passwordHash,
      city: input.city,
      phone: input.phone,
    });

    if (input.accountType === "shelter") {
      try {
        await Shelter.create({
          ownerUserId: user._id,
          name: input.shelterName,
          address: input.shelterAddress,
          city: input.city,
          phone: input.shelterPhone,
        });
      } catch (error) {
        await user.deleteOne();
        throw error;
      }
    }

    req.session.userId = String(user._id);
    await new Promise<void>((resolve, reject) => {
      req.session.save((error) => (error ? reject(error) : resolve()));
    });
    res.status(201).json({ user: await getAccount(String(user._id)) });
  }),
);

app.post(
  "/api/auth/login",
  route(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({ email: input.email.toLowerCase() }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
      res.status(401).json({ error: "Email or password is incorrect." });
      return;
    }
    req.session.userId = String(user._id);
    await new Promise<void>((resolve, reject) => {
      req.session.save((error) => (error ? reject(error) : resolve()));
    });
    res.json({ user: await getAccount(String(user._id)) });
  }),
);

app.get(
  "/api/auth/me",
  route(async (req, res) => {
    res.json({ user: req.session.userId ? await getAccount(req.session.userId) : null });
  }),
);

app.post(
  "/api/auth/logout",
  route(async (req, res) => {
    await new Promise<void>((resolve, reject) => {
      req.session.destroy((error) => (error ? reject(error) : resolve()));
    });
    res.clearCookie("connect.sid");
    res.sendStatus(204);
  }),
);

app.patch(
  "/api/account/profile",
  requireAuth,
  route(async (req, res) => {
    const input = profileSchema.parse(req.body);
    const user = await User.findById(req.session.userId).select("+passwordHash");
    if (!user) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }

    if (user.accountType === "personal" && (!input.firstName || !input.lastName)) {
      res.status(400).json({ error: "First and last name are required for personal accounts." });
      return;
    }
    if (
      user.accountType === "shelter" &&
      (!input.shelterName || !input.shelterAddress || !input.shelterPhone)
    ) {
      res.status(400).json({ error: "Shelter name, address, and public phone are required." });
      return;
    }
    if (input.newPassword) {
      if (!input.currentPassword || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
        res.status(400).json({ error: "Your current password is incorrect." });
        return;
      }
      user.passwordHash = await bcrypt.hash(input.newPassword, 12);
    }

    user.firstName = user.accountType === "personal" ? input.firstName! : "";
    user.lastName = user.accountType === "personal" ? input.lastName! : "";
    user.email = input.email.toLowerCase();
    user.city = input.city;
    user.phone = input.phone;
    await user.save();

    if (user.accountType === "shelter") {
      const shelter = await Shelter.findOne({ ownerUserId: user._id });
      if (!shelter) {
        res.status(409).json({ error: "This shelter account is missing its shelter profile." });
        return;
      }
      shelter.name = input.shelterName!;
      shelter.address = input.shelterAddress!;
      shelter.city = input.city;
      shelter.phone = input.shelterPhone!;
      await shelter.save();
    }

    const authorDisplayName = await getDisplayName(user);
    await Promise.all([
      CommunityPost.updateMany({ authorId: user._id }, { $set: { authorDisplayName } }),
      Comment.updateMany({ authorId: user._id }, { $set: { authorDisplayName } }),
    ]);
    await invalidatePublicCaches();
    res.json({ user: await getAccount(String(user._id)) });
  }),
);

app.delete(
  "/api/account",
  requireAuth,
  route(async (req, res) => {
    const user = await User.findById(req.session.userId);
    if (!user) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }

    const listings = await PetListing.find({ creatorId: user._id }).lean<PetRecord[]>();
    const actorId = String(user._id);
    await getClickHouse().command({
      query: "ALTER TABLE pet_events DELETE WHERE actorId = {actorId:String}",
      query_params: { actorId },
    });
    await Promise.all([
      CommunityPost.updateMany(
        { authorId: user._id },
        { $set: { authorId: null, authorDisplayName: "deleted_user" } },
      ),
      Comment.updateMany(
        { authorId: user._id },
        { $set: { authorId: null, authorDisplayName: "deleted_user" } },
      ),
      Favorite.deleteMany({ userId: user._id }),
      PostLike.deleteMany({ userId: user._id }),
      AnalyticsOutbox.deleteMany({ actorId }),
    ]);
    await removePetListings(listings);
    await Shelter.deleteMany({ ownerUserId: user._id });
    await user.deleteOne();
    await invalidatePublicCaches();
    await new Promise<void>((resolve, reject) => {
      req.session.destroy((error) => (error ? reject(error) : resolve()));
    });
    res.clearCookie("connect.sid");
    res.sendStatus(204);
  }),
);

app.post(
  "/api/uploads",
  requireAuth,
  imageUpload.array("photos", 10),
  (req, res) => {
    const files = req.files;
    if (!Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: "Select at least one photo to upload." });
      return;
    }
    res.status(201).json({ photos: files.map((file) => `/api/pet-photos/${file.filename}`) });
  },
);

app.get(
  "/api/pet-photos/:photoId",
  route(async (req, res, next) => {
    if (!isValidObjectId(req.params.photoId)) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }

    const bucket = getPetPhotoBucket();
    const photoId = new mongoose.Types.ObjectId(req.params.photoId);
    const file = await bucket.find({ _id: photoId }).limit(1).next();
    const petId = file?.metadata?.petId;
    const photoPath = `/api/pet-photos/${photoId.toHexString()}`;
    if (
      !file ||
      typeof petId !== "string" ||
      !(await PetListing.exists({ _id: petId, photos: photoPath }))
    ) {
      res.status(404).json({ error: "Photo not found." });
      return;
    }

    const contentType = file.metadata?.contentType;
    if (typeof contentType !== "string" || !Object.keys(imageExtensions).includes(contentType)) {
      throw new Error(`Photo ${photoId.toHexString()} has an unsupported stored content type.`);
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400, immutable");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const downloadStream = bucket.openDownloadStream(photoId);
    downloadStream.once("error", (error) => {
      if (res.headersSent) {
        console.error(`Could not stream pet photo ${photoId.toHexString()}:`, error);
        res.destroy(error);
      } else {
        next(error);
      }
    });
    downloadStream.pipe(res);
  }),
);

app.get(
  "/api/pets",
  route(async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid pet filters." });
      return;
    }
    if (
      parsed.data.minAgeMonths !== undefined &&
      parsed.data.maxAgeMonths !== undefined &&
      parsed.data.minAgeMonths > parsed.data.maxAgeMonths
    ) {
      res.status(400).json({ error: "Minimum age cannot be greater than maximum age." });
      return;
    }

    const filters = parsed.data;
    const { page: requestedPage, pageSize, ...petFilters } = filters;
    const filter = {
      status: "available",
      ...(petFilters.source ? { source: petFilters.source } : {}),
      ...(petFilters.species ? { species: petFilters.species } : {}),
      ...(petFilters.city ? { city: { $regex: escapeRegex(petFilters.city), $options: "i" } } : {}),
      ...(petFilters.q
        ? {
            $or: ["name", "breed", "city"].map((field) => ({
              [field]: { $regex: escapeRegex(petFilters.q!), $options: "i" },
            })),
          }
        : {}),
      ...(petFilters.minAgeMonths !== undefined || petFilters.maxAgeMonths !== undefined
        ? {
            ageMonths: {
              ...(petFilters.minAgeMonths !== undefined ? { $gte: petFilters.minAgeMonths } : {}),
              ...(petFilters.maxAgeMonths !== undefined ? { $lte: petFilters.maxAgeMonths } : {}),
            },
          }
        : {}),
    };
    const version = await cacheVersion("cache:version:pets");
    const cacheKeyForPage = (page: number) => {
      const pageFilters = { ...filters, page };
      return `cache:pets:v2:${version}:${createHash("sha1").update(JSON.stringify(pageFilters)).digest("hex")}`;
    };
    const cacheKey = cacheKeyForPage(requestedPage);
    const cached = await readCache<{
      pets: PetDto[];
      pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
    }>(cacheKey);
    if (cached) {
      warmFirstPages(
        `pets:${cacheKeyForPage(1)}`,
        cached.pagination.totalPages,
        cacheKeyForPage,
        async (page) => {
          const records = await PetListing.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * pageSize)
            .limit(pageSize)
            .lean<PetRecord[]>();
          return {
            pets: await presentPets(records),
            pagination: { page, pageSize, totalItems: cached.pagination.totalItems, totalPages: cached.pagination.totalPages },
          };
        },
        45,
      );
      res.json(cached);
      return;
    }

    const totalItems = await PetListing.countDocuments(filter);
    const totalPages = Math.ceil(totalItems / pageSize);
    const page = Math.min(requestedPage, Math.max(1, totalPages));
    const loadPage = async (pageNumber: number) => {
      const records = await PetListing.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((pageNumber - 1) * pageSize)
        .limit(pageSize)
        .lean<PetRecord[]>();
      return {
        pets: await presentPets(records),
        pagination: { page: pageNumber, pageSize, totalItems, totalPages },
      };
    };
    const response = await loadPage(page);
    const cacheWritten = await writeCache(cacheKey, response, 45);
    if (cacheWritten) {
      warmFirstPages(
        `pets:${cacheKeyForPage(1)}`,
        totalPages,
        cacheKeyForPage,
        loadPage,
        45,
      );
    }
    res.json(response);
  }),
);

app.get(
  "/api/pets/suggestions",
  route(async (_req, res) => {
    const cached = await readCache<PetDto[]>("cache:suggestions");
    if (cached) {
      res.json({ pets: cached });
      return;
    }

    const result = await getClickHouse().query({
      query: `SELECT petId,
        uniqExactIf(eventId, eventType = 'pet_view') AS views,
        uniqExactIf(eventId, eventType = 'favorite_added') AS favorites
      FROM pet_events
      WHERE occurredAt >= now() - INTERVAL 30 DAY
      GROUP BY petId`,
    });
    const metrics = (await result.json<{ petId: string; views: number; favorites: number }>()).data;
    const metricByPet = new Map(metrics.map((row) => [row.petId, row]));
    const records = await PetListing.find({ status: "available" })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean<PetRecord[]>();
    const presented = await presentPets(records);
    const byId = new Map(presented.map((pet) => [pet.id, pet]));
    const suggestions = records
      .map((record) => {
        const pet = byId.get(String(record._id));
        const metric = metricByPet.get(String(record._id));
        return {
          pet,
          attention: Number(metric?.views ?? 0) + Number(metric?.favorites ?? 0) * 3,
          createdAt: record.createdAt,
        };
      })
      .filter((entry): entry is { pet: PetDto; attention: number; createdAt: Date } => Boolean(entry.pet))
      .sort((left, right) => left.attention - right.attention || left.createdAt.getTime() - right.createdAt.getTime())
      .slice(0, 4)
      .map((entry) => entry.pet);

    await writeCache("cache:suggestions", suggestions, 180);
    res.json({ pets: suggestions });
  }),
);

app.get(
  "/api/pets/:petId",
  route(async (req, res) => {
    if (!isValidObjectId(req.params.petId)) {
      res.status(404).json({ error: "Pet not found." });
      return;
    }
    const record = (await PetListing.findOne({ _id: req.params.petId, status: "available" }).lean()) as
      | PetRecord
      | null;
    if (!record) {
      res.status(404).json({ error: "Pet not found." });
      return;
    }
    const [pet] = await presentPets([record]);
    await queueAnalytics("pet_view", req.session.userId ?? "", pet.id);
    res.json({ pet });
  }),
);

app.post(
  "/api/pets",
  requireAuth,
  route(async (req, res) => {
    const input = petSchema.parse(req.body);
    const photoIds = input.photos.flatMap((photo) => {
      const photoId = getPetPhotoId(photo);
      return photoId ? [photoId] : [];
    });
    if (new Set(photoIds.map((photoId) => photoId.toHexString())).size !== photoIds.length) {
      res.status(400).json({ error: "Each uploaded photo can only be used once." });
      return;
    }

    const user = await User.findById(req.session.userId);
    if (!user) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }

    if (photoIds.length) {
      const pendingPhotos = await getPetPhotoBucket()
        .find({
          _id: { $in: photoIds },
          "metadata.ownerId": String(user._id),
          "metadata.petId": null,
        })
        .toArray();
      if (pendingPhotos.length !== photoIds.length) {
        res.status(400).json({ error: "One or more uploaded photos are invalid or have already been used." });
        return;
      }
    }

    const listing = await PetListing.create({
      creatorId: user._id,
      source: user.accountType === "shelter" ? "shelter" : "gift",
      shelterId:
        user.accountType === "shelter"
          ? (await Shelter.findOne({ ownerUserId: user._id }))?._id
          : undefined,
      ...input,
    });
    if (user.accountType === "shelter" && !listing.shelterId) {
      await listing.deleteOne();
      res.status(409).json({ error: "This shelter account is missing its shelter profile." });
      return;
    }
    if (!(await attachUploadedPetPhotos(listing._id, String(user._id), photoIds))) {
      res.status(409).json({ error: "One or more uploaded photos have already been attached to another listing." });
      return;
    }

    await invalidatePublicCaches();
    const [pet] = await presentPets([listing.toObject() as PetRecord]);
    res.status(201).json({ pet });
  }),
);

app.get(
  "/api/favorites",
  requireAuth,
  route(async (req, res) => {
    const records = await Favorite.find({ userId: req.session.userId }).select("petId").lean();
    res.json({ petIds: records.map((record) => String(record.petId)) });
  }),
);

app.get(
  "/api/account/listings",
  requireAuth,
  route(async (req, res) => {
    const records = await PetListing.find({ creatorId: req.session.userId })
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean<PetRecord[]>();
    res.json({ pets: await presentPets(records) });
  }),
);

app.get(
  "/api/account/favorites",
  requireAuth,
  route(async (req, res) => {
    const favorites = await Favorite.find({ userId: req.session.userId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const records = await PetListing.find({
      _id: { $in: favorites.map((favorite) => favorite.petId) },
      status: { $in: ["available", "taken"] },
    }).lean<PetRecord[]>();
    const byId = new Map((await presentPets(records)).map((pet) => [pet.id, pet]));
    res.json({ pets: favorites.flatMap((favorite) => {
      const pet = byId.get(String(favorite.petId));
      return pet ? [pet] : [];
    }) });
  }),
);

app.get(
  "/api/account/statistics",
  requireAuth,
  route(async (_req, res) => {
    const [engagementResult, adoptionResult] = await Promise.all([
      getClickHouse().query({
        query: `SELECT
        uniqExactIf(eventId, eventType = 'pet_view') AS petViews,
        uniqExactIf(tuple(actorId, petId), eventType = 'favorite_added') AS favoritesAdded
      FROM pet_events
      WHERE occurredAt >= now() - INTERVAL 30 DAY`,
      }),
      getClickHouse().query({
        query: `SELECT countIf(latestEvent = 'pet_adopted') AS petsAdopted
        FROM (
          SELECT petId, argMax(eventType, occurredAt) AS latestEvent
          FROM pet_events
          WHERE occurredAt >= now() - INTERVAL 30 DAY
            AND eventType IN ('pet_adopted', 'pet_unadopted')
            AND petId != ''
          GROUP BY petId
        )`,
      }),
    ]);
    const [engagement] = (await engagementResult.json<{
      petViews: number;
      favoritesAdded: number;
    }>()).data;
    const [adoptions] = (await adoptionResult.json<{ petsAdopted: number }>()).data;
    res.json({
      periodDays: 30,
      petViews: Number(engagement?.petViews ?? 0),
      favoritesAdded: Number(engagement?.favoritesAdded ?? 0),
      petsAdopted: Number(adoptions?.petsAdopted ?? 0),
    });
  }),
);

app.put(
  "/api/pets/:petId/favorite",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.petId)) {
      res.status(404).json({ error: "Pet not found." });
      return;
    }
    const pet = await PetListing.findOne({ _id: req.params.petId, status: "available" });
    if (!pet) {
      res.status(404).json({ error: "Pet not found." });
      return;
    }
    const result = await Favorite.updateOne(
      { userId: req.session.userId, petId: pet._id },
      { $setOnInsert: { userId: req.session.userId, petId: pet._id } },
      { upsert: true },
    );
    if (result.upsertedCount) {
      await queueAnalytics("favorite_added", req.session.userId, String(pet._id));
    }
    res.json({ saved: true });
  }),
);

app.delete(
  "/api/pets/:petId/favorite",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.petId)) {
      res.status(404).json({ error: "Pet not found." });
      return;
    }
    const result = await Favorite.deleteOne({ userId: req.session.userId, petId: req.params.petId });
    if (result.deletedCount) {
      await queueAnalytics("favorite_removed", req.session.userId, req.params.petId);
    }
    res.sendStatus(204);
  }),
);

app.patch(
  "/api/pets/:petId/status",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.petId)) {
      res.status(404).json({ error: "Pet listing not found." });
      return;
    }
    const { status } = petStatusSchema.parse(req.body);
    const pet = await PetListing.findOne({ _id: req.params.petId, creatorId: req.session.userId });
    if (!pet) {
      res.status(404).json({ error: "Pet listing not found." });
      return;
    }
    const markedAdopted = status === "taken" && pet.status !== "taken";
    const unmarkedAdopted = status === "available" && pet.status === "taken";
    pet.status = status;
    pet.takenAt = status === "taken" ? pet.takenAt ?? new Date() : null;
    await pet.save();
    if (markedAdopted) {
      // Retain the listing id for reversals, but never attach adoption counts to a user.
      await queueAnalytics("pet_adopted", "", String(pet._id));
    } else if (unmarkedAdopted) {
      await queueAnalytics("pet_unadopted", "", String(pet._id));
    }
    await invalidatePublicCaches();
    const [presented] = await presentPets([pet.toObject() as PetRecord]);
    res.json({ pet: presented });
  }),
);

app.delete(
  "/api/pets/:petId",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.petId)) {
      res.status(404).json({ error: "Pet listing not found." });
      return;
    }
    const pet = await PetListing.findOne({ _id: req.params.petId, creatorId: req.session.userId }).lean<PetRecord | null>();
    if (!pet) {
      res.status(404).json({ error: "Pet listing not found." });
      return;
    }
    await removePetListings([pet]);
    res.sendStatus(204);
  }),
);

async function presentPosts(userId: string | undefined, requestedPage: number, pageSize: number) {
  const totalItems = await CommunityPost.countDocuments();
  const totalPages = Math.ceil(totalItems / pageSize);
  const page = Math.min(requestedPage, Math.max(1, totalPages));
  const records = await CommunityPost.find()
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .lean();
  const postIds = records.map((post) => post._id);
  const [comments, likes] = await Promise.all([
    Comment.find({ postId: { $in: postIds } }).sort({ createdAt: 1 }).lean(),
    PostLike.find({ postId: { $in: postIds } }).select("postId userId").lean(),
  ]);
  const authorIds = [
    ...new Set([
      ...records.flatMap((post) => (post.authorId ? [String(post.authorId)] : [])),
      ...comments.flatMap((comment) => (comment.authorId ? [String(comment.authorId)] : [])),
    ]),
  ];
  const users = await User.find({ _id: { $in: authorIds } })
    .select("firstName lastName accountType")
    .lean();
  const shelterOwnerIds = users
    .filter((user) => user.accountType === "shelter")
    .map((user) => user._id);
  const shelters = await Shelter.find({ ownerUserId: { $in: shelterOwnerIds } })
    .select("ownerUserId name")
    .lean();
  const userById = new Map(users.map((user) => [String(user._id), user]));
  const shelterNameByOwnerId = new Map(shelters.map((shelter) => [String(shelter.ownerUserId), shelter.name]));
  const displayName = (authorId: Types.ObjectId | null | undefined, snapshot: string) => {
    if (snapshot) return snapshot;
    if (!authorId) return "deleted_user";
    const author = userById.get(String(authorId));
    if (!author) return "deleted_user";
    return author.accountType === "shelter"
      ? shelterNameByOwnerId.get(String(authorId)) ?? "Shelter"
      : `${author.firstName} ${author.lastName}`.trim() || "Community member";
  };
  const commentsByPost = new Map<string, typeof comments>();
  for (const comment of comments) {
    const key = String(comment.postId);
    commentsByPost.set(key, [...(commentsByPost.get(key) ?? []), comment]);
  }
  const likesByPost = new Map<string, typeof likes>();
  for (const like of likes) {
    const key = String(like.postId);
    likesByPost.set(key, [...(likesByPost.get(key) ?? []), like]);
  }

  const posts = records.map((post) => {
    const author = post.authorId ? userById.get(String(post.authorId)) : undefined;
    const postLikes = likesByPost.get(String(post._id)) ?? [];
    return {
      id: String(post._id),
      title: post.title,
      body: post.body,
      createdAt: post.createdAt,
      author: {
        name: displayName(post.authorId, post.authorDisplayName),
        accountType: author?.accountType ?? "personal",
      },
      ownedByMe: Boolean(userId && String(post.authorId) === userId),
      likeCount: postLikes.length,
      likedByMe: userId ? postLikes.some((like) => String(like.userId) === userId) : false,
      comments: (commentsByPost.get(String(post._id)) ?? []).map((comment) => {
        return {
          id: String(comment._id),
          body: comment.body,
          author: displayName(comment.authorId, comment.authorDisplayName),
          createdAt: comment.createdAt,
          ownedByMe: Boolean(userId && String(comment.authorId) === userId),
        };
      }),
    };
  });
  return { posts, pagination: { page, pageSize, totalItems, totalPages } };
}

app.get(
  "/api/community/posts",
  route(async (req, res) => {
    const parsed = communityQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid community page." });
      return;
    }
    const { page, pageSize } = parsed.data;
    const userId = req.session.userId;
    const version = await cacheVersion("cache:version:community");
    const cacheKeyForPage = (pageNumber: number) =>
      `cache:community:${version}:${userId ?? "guest"}:${pageNumber}:${pageSize}`;
    const cacheKey = cacheKeyForPage(page);
    const cached = await readCache<Awaited<ReturnType<typeof presentPosts>>>(cacheKey);
    if (cached) {
      warmFirstPages(
        `community:${cacheKeyForPage(1)}`,
        cached.pagination.totalPages,
        cacheKeyForPage,
        (pageNumber) => presentPosts(userId, pageNumber, pageSize),
        30,
      );
      res.json(cached);
      return;
    }
    const response = await presentPosts(userId, page, pageSize);
    const cacheable = await writeCache(cacheKey, response, 30);
    if (cacheable) {
      warmFirstPages(
        `community:${cacheKeyForPage(1)}`,
        response.pagination.totalPages,
        cacheKeyForPage,
        (pageNumber) => presentPosts(userId, pageNumber, pageSize),
        30,
      );
    }
    res.json(response);
  }),
);

app.post(
  "/api/community/posts",
  requireAuth,
  route(async (req, res) => {
    const input = postSchema.parse(req.body);
    const author = await User.findById(req.session.userId);
    if (!author) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }
    const post = await CommunityPost.create({
      ...input,
      authorId: author._id,
      authorDisplayName: await getDisplayName(author),
    });
    await invalidatePublicCaches();
    await queueAnalytics("community_post_created", req.session.userId);
    res.status(201).json({ id: String(post._id) });
  }),
);

app.post(
  "/api/community/posts/:postId/comments",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.postId)) {
      res.status(404).json({ error: "Post not found." });
      return;
    }
    const input = commentSchema.parse(req.body);
    const post = await CommunityPost.findById(req.params.postId);
    if (!post) {
      res.status(404).json({ error: "Post not found." });
      return;
    }
    const author = await User.findById(req.session.userId);
    if (!author) {
      res.status(401).json({ error: "Please sign in again." });
      return;
    }
    const comment = await Comment.create({
      postId: post._id,
      authorId: author._id,
      authorDisplayName: await getDisplayName(author),
      body: input.body,
    });
    await invalidatePublicCaches();
    res.status(201).json({ id: String(comment._id) });
  }),
);

app.put(
  "/api/community/posts/:postId/like",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.postId)) {
      res.status(404).json({ error: "Post not found." });
      return;
    }
    const post = await CommunityPost.findById(req.params.postId);
    if (!post) {
      res.status(404).json({ error: "Post not found." });
      return;
    }
    await PostLike.updateOne(
      { postId: post._id, userId: req.session.userId },
      { $setOnInsert: { postId: post._id, userId: req.session.userId } },
      { upsert: true },
    );
    await invalidatePublicCaches();
    res.json({ liked: true });
  }),
);

app.delete(
  "/api/community/posts/:postId/like",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.postId)) {
      res.status(404).json({ error: "Post not found." });
      return;
    }
    await PostLike.deleteOne({ postId: req.params.postId, userId: req.session.userId });
    await invalidatePublicCaches();
    res.sendStatus(204);
  }),
);

app.delete(
  "/api/community/posts/:postId",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.postId)) {
      res.status(404).json({ error: "Post not found." });
      return;
    }
    const post = await CommunityPost.findOne({
      _id: req.params.postId,
      authorId: req.session.userId,
    });
    if (!post) {
      res.status(404).json({ error: "Post not found." });
      return;
    }
    await Promise.all([
      Comment.deleteMany({ postId: post._id }),
      PostLike.deleteMany({ postId: post._id }),
      post.deleteOne(),
    ]);
    await invalidatePublicCaches();
    res.sendStatus(204);
  }),
);

app.delete(
  "/api/community/posts/:postId/comments/:commentId",
  requireAuth,
  route(async (req, res) => {
    if (!isValidObjectId(req.params.postId) || !isValidObjectId(req.params.commentId)) {
      res.status(404).json({ error: "Comment not found." });
      return;
    }
    const result = await Comment.deleteOne({
      _id: req.params.commentId,
      postId: req.params.postId,
      authorId: req.session.userId,
    });
    if (!result.deletedCount) {
      res.status(404).json({ error: "Comment not found." });
      return;
    }
    await invalidatePublicCaches();
    res.sendStatus(204);
  }),
);

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: error.issues[0]?.message ?? "Invalid request." });
    return;
  }
  if (error instanceof multer.MulterError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof UploadValidationError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error && typeof error === "object" && "code" in error && error.code === 11000) {
    res.status(409).json({ error: "An account with that email already exists." });
    return;
  }
  console.error("API request failed:", error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
};
app.use(errorHandler);

async function start() {
  if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  await connectInfrastructure();
  await mkdir(uploadDirectory, { recursive: true });
  await migrateLegacyPetPhotos();
  app.listen(port, "0.0.0.0", () => {
    console.log(`Raining Cats and Dogs API listening on http://localhost:${port}`);
  });
  const worker = setInterval(() => {
    void flushAnalytics().catch((error) => console.error("Analytics worker failed:", error));
  }, 3000);
  worker.unref();
  const takenPetCleanup = setInterval(() => {
    void expireTakenPets().catch((error) => console.error("Taken pet cleanup failed:", error));
  }, 60_000);
  takenPetCleanup.unref();
  void expireTakenPets().catch((error) => console.error("Taken pet cleanup failed:", error));
  const photoUploadCleanup = setInterval(() => {
    void expirePendingPetPhotoUploads().catch((error) =>
      console.error("Pending photo upload cleanup failed:", error),
    );
  }, 60_000);
  photoUploadCleanup.unref();
  void expirePendingPetPhotoUploads().catch((error) =>
    console.error("Pending photo upload cleanup failed:", error),
  );
}

void start().catch(async (error) => {
  console.error("API startup failed:", error);
  try {
    await closeInfrastructure();
  } catch (closeError) {
    console.error("Could not close infrastructure after startup failure:", closeError);
  }
  process.exitCode = 1;
});
