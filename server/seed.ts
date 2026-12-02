import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { closeInfrastructure, connectInfrastructure } from "./infra";
import { PetListing, Shelter, User } from "./models";

const shelterEmail = "demo-shelter@seed.invalid";
const giftEmail = "demo-person@seed.invalid";

const samplePets = [
  {
    name: "Poppy",
    species: "Dog",
    breed: "Golden retriever mix",
    ageMonths: 18,
    description: "A gentle, sunny companion who loves walks and meeting new people.",
    city: "Vilnius",
    source: "shelter",
    imageUrl: "https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=900&q=85",
    owner: "shelter",
    createdAt: new Date("2026-10-10T10:00:00Z"),
  },
  {
    name: "Juniper",
    species: "Dog",
    breed: "Whippet mix",
    ageMonths: 30,
    description: "A soft-hearted couch enthusiast who would love a cozy spot in the sun.",
    city: "Vilnius",
    source: "shelter",
    imageUrl: "https://images.unsplash.com/photo-1518717758536-85ae29035b6d?auto=format&fit=crop&w=900&q=85",
    owner: "shelter",
    createdAt: new Date("2026-10-08T10:00:00Z"),
  },
  {
    name: "Olive",
    species: "Cat",
    breed: "Domestic shorthair",
    ageMonths: 42,
    description: "A calm observer who warms up with a slow blink and a sunny windowsill.",
    city: "Šiauliai",
    source: "shelter",
    imageUrl: "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=900&q=85",
    owner: "shelter",
    createdAt: new Date("2026-10-05T10:00:00Z"),
  },
  {
    name: "Benny",
    species: "Dog",
    breed: "Terrier mix",
    ageMonths: 7,
    description: "A curious puppy with a lot of energy and a growing collection of squeaky toys.",
    city: "Kaunas",
    source: "shelter",
    imageUrl: "https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&w=900&q=85",
    owner: "shelter",
    createdAt: new Date("2026-10-01T10:00:00Z"),
  },
  {
    name: "Miso",
    species: "Cat",
    breed: "Tabby",
    ageMonths: 9,
    description: "A curious, chatty kitten looking for a calm home and a lap to nap on.",
    city: "Kaunas",
    source: "gift",
    imageUrl: "https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&w=900&q=85",
    owner: "person",
    createdAt: new Date("2026-10-12T10:00:00Z"),
  },
  {
    name: "Teddy",
    species: "Rabbit",
    breed: "Lop-eared rabbit",
    ageMonths: 14,
    description: "A sweet, quiet companion who loves fresh greens and room to explore.",
    city: "Klaipėda",
    source: "gift",
    imageUrl: "https://images.unsplash.com/photo-1585110396000-c9ffd4e4b308?auto=format&fit=crop&w=900&q=85",
    owner: "person",
    createdAt: new Date("2026-10-11T10:00:00Z"),
  },
  {
    name: "Suki",
    species: "Cat",
    breed: "Calico",
    ageMonths: 24,
    description: "An affectionate cat who likes a little playtime followed by a very long nap.",
    city: "Vilnius",
    source: "gift",
    imageUrl: "https://images.unsplash.com/photo-1495360010541-f48722b34f7d?auto=format&fit=crop&w=900&q=85",
    owner: "person",
    createdAt: new Date("2026-10-09T10:00:00Z"),
  },
];

async function seed() {
  await connectInfrastructure();

  const shelterPasswordHash = await bcrypt.hash(randomUUID(), 12);
  const shelterUser = await User.findOneAndUpdate(
    { email: shelterEmail },
    {
      $setOnInsert: {
        accountType: "shelter",
        firstName: "Rūta",
        lastName: "Tails",
        email: shelterEmail,
        passwordHash: shelterPasswordHash,
        city: "Vilnius",
        phone: "+37060000001",
      },
    },
    { upsert: true, new: true },
  );
  const shelter = await Shelter.findOneAndUpdate(
    { ownerUserId: shelterUser._id },
    {
      $setOnInsert: {
        name: "Tails & Trails Shelter",
        address: "12 Green Lane",
        city: "Vilnius",
        phone: "+37060000002",
        description: "A community shelter helping local pets find caring homes.",
      },
    },
    { upsert: true, new: true },
  );

  const personPasswordHash = await bcrypt.hash(randomUUID(), 12);
  const personUser = await User.findOneAndUpdate(
    { email: giftEmail },
    {
      $setOnInsert: {
        accountType: "personal",
        firstName: "Eglė",
        lastName: "Petrauskė",
        email: giftEmail,
        passwordHash: personPasswordHash,
        city: "Kaunas",
        phone: "+37060000003",
      },
    },
    { upsert: true, new: true },
  );

  for (const pet of samplePets) {
    const ownerId = pet.owner === "shelter" ? shelterUser._id : personUser._id;
    await PetListing.findOneAndUpdate(
      { creatorId: ownerId, name: pet.name },
      {
        $setOnInsert: {
          creatorId: ownerId,
          shelterId: pet.owner === "shelter" ? shelter._id : undefined,
          source: pet.source,
          name: pet.name,
          species: pet.species,
          breed: pet.breed,
          ageMonths: pet.ageMonths,
          description: pet.description,
          city: pet.city,
          imageUrl: pet.imageUrl,
          status: "available",
          createdAt: pet.createdAt,
          updatedAt: pet.createdAt,
        },
      },
      { upsert: true, new: true, timestamps: false },
    );
  }

  console.log(`Seeded ${samplePets.length} sample pets and one shelter profile.`);
}

void seed()
  .catch((error) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeInfrastructure();
  });
