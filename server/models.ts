import { model, Schema, type InferSchemaType, type Types } from "mongoose";

const userSchema = new Schema(
  {
    accountType: { type: String, enum: ["personal", "shelter"], required: true },
    firstName: { type: String, default: "", trim: true, maxlength: 80 },
    lastName: { type: String, default: "", trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
  },
  { timestamps: true },
);
userSchema.index({ email: 1 }, { unique: true });

const shelterSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    address: { type: String, required: true, trim: true, maxlength: 240 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    description: { type: String, default: "", maxlength: 1200 },
  },
  { timestamps: true },
);

const petListingSchema = new Schema(
  {
    creatorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    shelterId: { type: Schema.Types.ObjectId, ref: "Shelter" },
    source: { type: String, enum: ["shelter", "gift"], required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    species: { type: String, enum: ["Dog", "Cat", "Rabbit", "Other"], required: true },
    breed: { type: String, required: true, trim: true, maxlength: 100 },
    ageMonths: { type: Number, required: true, min: 0, max: 1200 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 2400 },
    photos: {
      type: [String],
      required: true,
      validate: {
        validator: (photos: string[]) => photos.length >= 1 && photos.length <= 10,
        message: "A pet listing must have between one and ten photos.",
      },
    },
    status: { type: String, enum: ["available", "taken"], default: "available" },
    takenAt: { type: Date, default: null },
  },
  { timestamps: true },
);
petListingSchema.index({ status: 1, source: 1, species: 1, city: 1, ageMonths: 1, createdAt: -1 });
petListingSchema.index({ status: 1, takenAt: 1 });
export type PetListingRecord = InferSchemaType<typeof petListingSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
};

const favoriteSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    petId: { type: Schema.Types.ObjectId, ref: "PetListing", required: true },
  },
  { timestamps: true },
);
favoriteSchema.index({ userId: 1, petId: 1 }, { unique: true });

const communityPostSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    authorDisplayName: { type: String, default: "" },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
  },
  { timestamps: true },
);

const commentSchema = new Schema(
  {
    postId: { type: Schema.Types.ObjectId, ref: "CommunityPost", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    authorDisplayName: { type: String, default: "" },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
);
commentSchema.index({ postId: 1, createdAt: 1 });

const postLikeSchema = new Schema(
  {
    postId: { type: Schema.Types.ObjectId, ref: "CommunityPost", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);
postLikeSchema.index({ postId: 1, userId: 1 }, { unique: true });

const analyticsOutboxSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true },
    eventType: { type: String, required: true },
    actorId: { type: String, default: "" },
    petId: { type: String, default: "" },
    occurredAt: { type: Date, required: true },
    deliveredAt: { type: Date, default: null },
    nextAttemptAt: { type: Date, default: Date.now },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: "" },
  },
  { timestamps: true },
);
analyticsOutboxSchema.index({ deliveredAt: 1, nextAttemptAt: 1, createdAt: 1 });

export const User = model("User", userSchema);
export const Shelter = model("Shelter", shelterSchema);
export const PetListing = model("PetListing", petListingSchema);
export const Favorite = model("Favorite", favoriteSchema);
export const CommunityPost = model("CommunityPost", communityPostSchema);
export const Comment = model("Comment", commentSchema);
export const PostLike = model("PostLike", postLikeSchema);
export const AnalyticsOutbox = model("AnalyticsOutbox", analyticsOutboxSchema);
