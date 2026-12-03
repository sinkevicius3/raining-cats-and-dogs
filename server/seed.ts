import "dotenv/config";
import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import {
  closeInfrastructure,
  connectInfrastructure,
  getClickHouse,
  getPetPhotoBucket,
  redis,
} from "./infra";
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

const demoPassword = "demo-password-123";
const uploadDirectory = path.resolve(process.env.UPLOAD_DIR ?? "uploads");
const cities = ["Vilnius", "Kaunas", "Klaipėda", "Šiauliai", "Panevėžys", "Alytus"];
const petNames = [
  "Poppy", "Juniper", "Olive", "Benny", "Miso", "Teddy", "Suki", "Maple", "Milo", "Luna",
  "Clover", "Archie", "Nala", "Finn", "Willow", "Otis", "Daisy", "Pepper", "Sunny", "Mochi",
];
const shelterNames = [
  "Tails & Trails Shelter",
  "Vilnius Paws Home",
  "Second Chance Animal Care",
  "Kaunas Kind Hearts",
  "Happy Whiskers Rescue",
];
const personalNames = [
  ["Eglė", "Petrauskė"],
  ["Lukas", "Jankauskas"],
  ["Ieva", "Kazlauskaitė"],
  ["Matas", "Stankevičius"],
  ["Austėja", "Žukauskaitė"],
];
const photoUrl = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=960&q=80`;
const speciesProfiles = [
  {
    species: "Dog" as const,
    breeds: ["Mixed breed", "Labrador mix", "Terrier mix", "Spaniel mix", "Shepherd mix"],
    photos: [
      "1552053831-71594a27632d",
      "1518717758536-85ae29035b6d",
      "1517849845537-4d257902454a",
      "1543466835-00a7907e9de1",
      "1548199973-03cce0bbc87b",
      "1583337130417-3346a1be7dee",
    ],
    description: "A friendly dog who enjoys gentle walks, kind company, and a cozy place to rest.",
  },
  {
    species: "Cat" as const,
    breeds: ["Domestic shorthair", "Tabby", "Calico", "Tuxedo cat", "Longhair mix"],
    photos: [
      "1514888286974-6c03e2ca1dba",
      "1573865526739-10659fec78a5",
      "1495360010541-f48722b34f7d",
      "1574158622682-e40e69881006",
      "1533738363-b7f9aef128ce",
      "1518791841217-8f162f1e1131",
    ],
    description: "A sweet, curious cat looking for a calm home, sunny windows, and patient friends.",
  },
  {
    species: "Rabbit" as const,
    breeds: ["Lop-eared rabbit", "Dwarf rabbit", "Lionhead mix", "Mixed rabbit"],
    photos: [
      photoUrl("1585110396000-c9ffd4e4b308"),
      photoUrl("1591382386627-349b692688ff"),
      "https://images.pexels.com/photos/19958076/pexels-photo-19958076.jpeg?auto=compress&cs=tinysrgb&w=960",
      "https://images.pexels.com/photos/3730206/pexels-photo-3730206.jpeg?auto=compress&cs=tinysrgb&w=960",
    ],
    description: "A gentle rabbit who needs room to explore, fresh greens, and a quiet place to settle.",
  },
  {
    species: "Other" as const,
    breeds: ["Hamster", "Guinea pig", "Small companion pet", "Mixed small pet"],
    photos: ["1425082661705-1834bfd09dca", "1548767797-d8c844163c4c"],
    description: "A small companion with a big personality, ready for a safe and caring home.",
  },
];
const postTopics = [
  ["Introducing our newest family member", "We have been getting to know each other one little routine at a time. What helped your pet settle in during the first week?"],
  ["How do you make vet visits easier?", "Our next check-up is coming up. I would love to hear your gentle, practical tips for making the trip feel less stressful."],
  ["A small win worth celebrating", "Today we tried something new together and it went better than expected. What recent little win has made you smile?"],
  ["Choosing the right food", "There are so many options to compare. How did you find a good everyday food for your pet?"],
  ["Help with a shy rescue pet", "We are taking things slowly and letting trust build at its own pace. What signs showed you your pet was beginning to feel at home?"],
  ["Favorite rainy-day activities?", "The weather has us spending more time indoors. What games or enrichment activities do your pets enjoy?"],
  ["Advice for a first-time pet owner", "I want to make sure we are prepared and building good habits from the start. What do you wish you had known?"],
  ["Share a photo-worthy moment", "Our pets always seem to do something funny when the camera is away. What is the latest moment you wish you had captured?"],
  ["Keeping a new routine", "We are working on a consistent daily rhythm. What routines have made life easier for you and your pet?"],
  ["What is your pet's favorite toy?", "We are looking for a few new ideas for playtime. Tell us about the toy your pet keeps coming back to."],
];

const toClickHouseDate = (date: Date) => date.toISOString().replace("T", " ").replace("Z", "");

async function clearAppData() {
  const existingPets = await PetListing.find().select("photos").lean<{ photos: string[] }[]>();
  const uploadedPhotos = existingPets
    .flatMap((pet) => pet.photos)
    .filter((photo) => photo.startsWith("/uploads/"))
    .map((photo) => photo.slice("/uploads/".length))
    .filter((filename) => /^[0-9a-f-]+\.(?:jpg|png|webp)$/i.test(filename));
  const photoBucket = getPetPhotoBucket();
  const storedPhotos = await photoBucket.find().toArray();

  await getClickHouse().command({ query: "TRUNCATE TABLE pet_events" });
  for await (const key of redis.scanIterator({ MATCH: "cache:*" })) {
    await redis.del(key);
  }
  for await (const key of redis.scanIterator({ MATCH: "rcd:session:*" })) {
    await redis.del(key);
  }
  await Promise.all(
    uploadedPhotos.map((filename) =>
      unlink(path.join(uploadDirectory, filename)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      }),
    ),
  );
  await Promise.all(storedPhotos.map((photo) => photoBucket.delete(photo._id)));
  await Promise.all([
    AnalyticsOutbox.deleteMany({}),
    Comment.deleteMany({}),
    CommunityPost.deleteMany({}),
    Favorite.deleteMany({}),
    PetListing.deleteMany({}),
    PostLike.deleteMany({}),
    Shelter.deleteMany({}),
    User.deleteMany({}),
  ]);
}

async function seed() {
  await connectInfrastructure();
  await clearAppData();

  const passwordHash = await bcrypt.hash(demoPassword, 12);
  const demoUsers = [
    ...shelterNames.map((name, index) => ({
      accountType: "shelter" as const,
      firstName: "",
      lastName: "",
      email: `shelter${index + 1}@example.test`,
      passwordHash,
      city: cities[index],
      phone: `+3706000100${index}`,
      name,
      address: `${index + 4} Green Lane`,
      shelterPhone: `+3706000200${index}`,
    })),
    ...personalNames.map(([firstName, lastName], index) => ({
      accountType: "personal" as const,
      firstName,
      lastName,
      email: `person${index + 1}@example.test`,
      passwordHash,
      city: cities[(index + 2) % cities.length],
      phone: `+3706000300${index}`,
    })),
  ];
  const users = await User.insertMany(
    demoUsers.map(({ accountType, firstName, lastName, email, passwordHash: hash, city, phone }) => ({
      accountType,
      firstName,
      lastName,
      email,
      passwordHash: hash,
      city,
      phone,
    })),
  );
  const shelterUsers = users.filter((user) => user.accountType === "shelter");
  const personalUsers = users.filter((user) => user.accountType === "personal");
  const shelters = await Shelter.insertMany(
    shelterUsers.map((owner, index) => {
      return {
        ownerUserId: owner._id,
        name: shelterNames[index],
        address: `${index + 4} Green Lane`,
        city: owner.city,
        phone: `+3706000200${index}`,
        description: "A local rescue team helping pets find patient, permanent homes.",
      };
    }),
  );
  const shelterIdByOwner = new Map(shelters.map((shelter) => [String(shelter.ownerUserId), shelter._id]));
  const displayNameByUser = new Map(
    users.map((user, index) => [
      String(user._id),
      user.accountType === "shelter" ? shelterNames[index % shelterNames.length] : `${user.firstName} ${user.lastName}`,
    ]),
  );
  const now = new Date();
  const petRecords = Array.from({ length: 200 }, (_, index) => {
    const source = index < 100 ? "shelter" : "gift";
    const categoryIndex = index % 100;
    const ownerIndex = categoryIndex % 5;
    const owner = source === "shelter" ? shelterUsers[ownerIndex] : personalUsers[ownerIndex];
    const profile = speciesProfiles[Math.floor(categoryIndex / 5) % speciesProfiles.length];
    const ageMonths = (categoryIndex * 7 + (source === "gift" ? 11 : 0)) % 121;
    const createdAt = new Date(now.getTime() - ((categoryIndex * 13 + index) % 60) * 86_400_000);
    const photoOffset = source === "gift" ? Math.ceil(profile.photos.length / 2) : 0;
    const selectedPhoto = profile.photos[
      (categoryIndex + Math.floor(categoryIndex / 3) + photoOffset) % profile.photos.length
    ];
    const markedAdopted = index % 25 === 0;
    return {
      creatorId: owner._id,
      ...(source === "shelter" ? { shelterId: shelterIdByOwner.get(String(owner._id)) } : {}),
      source,
      name: `${petNames[categoryIndex % petNames.length]} ${source === "shelter" ? "S" : "R"}-${String(categoryIndex + 1).padStart(3, "0")}`,
      species: profile.species,
      breed: profile.breeds[categoryIndex % profile.breeds.length],
      ageMonths,
      city: cities[(categoryIndex + (source === "gift" ? 2 : 0)) % cities.length],
      description: profile.description,
      photos: [selectedPhoto.startsWith("http") ? selectedPhoto : photoUrl(selectedPhoto)],
      status: markedAdopted ? "taken" : "available",
      takenAt: markedAdopted ? now : null,
      createdAt,
      updatedAt: createdAt,
    };
  });
  const pets = await PetListing.insertMany(petRecords);

  const favorites = users.flatMap((user, userIndex) =>
    Array.from({ length: 8 }, (_, favoriteIndex) => ({
      userId: user._id,
      petId: pets[(userIndex * 17 + favoriteIndex * 11) % pets.length]._id,
      createdAt: new Date(now.getTime() - ((userIndex + favoriteIndex) % 25) * 86_400_000),
      updatedAt: now,
    })),
  );
  await Favorite.insertMany(favorites);

  const posts = await CommunityPost.insertMany(
    Array.from({ length: 50 }, (_, index) => {
      const author = users[index % users.length];
      const [title, body] = postTopics[index % postTopics.length];
      const createdAt = new Date(now.getTime() - (index % 45) * 86_400_000);
      return {
        authorId: author._id,
        authorDisplayName: displayNameByUser.get(String(author._id)),
        title: `${title} #${String(index + 1).padStart(2, "0")}`,
        body,
        createdAt,
        updatedAt: createdAt,
      };
    }),
  );
  const comments = posts.flatMap((post, postIndex) =>
    Array.from({ length: 2 + (postIndex % 2) }, (_, commentIndex) => {
      const author = users[(postIndex + commentIndex + 1) % users.length];
      const createdAt = new Date(Math.min(
        now.getTime() - 1000,
        post.createdAt.getTime() + (commentIndex + 1) * 3_600_000,
      ));
      return {
        postId: post._id,
        authorId: author._id,
        authorDisplayName: displayNameByUser.get(String(author._id)),
        body: [
          "Taking it one step at a time worked well for us.",
          "A quiet routine and lots of patience made a big difference.",
          "Our vet helped us make a simple plan that felt manageable.",
        ][(postIndex + commentIndex) % 3],
        createdAt,
        updatedAt: createdAt,
      };
    }),
  );
  await Comment.insertMany(comments);
  const postLikes = posts.flatMap((post, postIndex) => {
    const likers = new Set(
      Array.from({ length: 2 + (postIndex % 8) }, (_, index) => users[(postIndex + index * 3) % users.length]._id),
    );
    return [...likers].map((userId) => ({
      postId: post._id,
      userId,
      createdAt: post.createdAt,
      updatedAt: post.createdAt,
    }));
  });
  await PostLike.insertMany(postLikes);

  const events: {
    eventId: string;
    occurredAt: string;
    eventType: string;
    actorId: string;
    petId: string;
  }[] = [];
  for (let petIndex = 0; petIndex < pets.length; petIndex += 1) {
    const viewCount = (petIndex * 11) % 25;
    for (let viewIndex = 0; viewIndex < viewCount; viewIndex += 1) {
      events.push({
        eventId: randomUUID(),
        occurredAt: toClickHouseDate(new Date(now.getTime() - ((petIndex + viewIndex) % 28) * 86_400_000)),
        eventType: "pet_view",
        actorId: String(users[(petIndex + viewIndex) % users.length]._id),
        petId: String(pets[petIndex]._id),
      });
    }
  }
  for (const pet of pets.filter((record) => record.status === "taken")) {
    events.push({
      eventId: randomUUID(),
      occurredAt: toClickHouseDate(pet.takenAt ?? now),
      eventType: "pet_adopted",
      actorId: "",
      petId: String(pet._id),
    });
  }
  for (const favorite of favorites) {
    events.push({
      eventId: randomUUID(),
      occurredAt: toClickHouseDate(favorite.createdAt),
      eventType: "favorite_added",
      actorId: String(favorite.userId),
      petId: String(favorite.petId),
    });
  }
  await getClickHouse().insert({ table: "pet_events", values: events, format: "JSONEachRow" });

  console.log("Replaced application data with 10 demo accounts, 100 shelter pets, 100 rehoming pets, and 50 community posts.");
  console.log(`Demo login password: ${demoPassword}`);
  console.log("Personal account: person1@example.test");
  console.log("Shelter account: shelter1@example.test");
  console.log(`Seeded ${favorites.length} saved pets, ${postLikes.length} post likes, ${comments.length} comments, and ${events.length} analytics events.`);
}

void seed()
  .catch((error) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeInfrastructure();
  });
