export type AccountType = "personal" | "shelter";

export type CurrentUser = {
  id: string;
  accountType: AccountType;
  firstName: string;
  lastName: string;
  email: string;
  city: string;
  phone: string;
  shelter: {
    name: string;
    address: string;
    city: string;
    phone: string;
  } | null;
};

export type Pet = {
  id: string;
  source: "shelter" | "gift";
  name: string;
  species: "Dog" | "Cat" | "Rabbit" | "Other";
  breed: string;
  ageMonths: number;
  city: string;
  description: string;
  photos: string[];
  status: "available" | "taken";
  takenAt: string | null;
  createdAt: string;
  contact: {
    name: string;
    phone: string;
    address: string;
    type: "shelter" | "personal";
  };
};

export type CommunityPost = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  author: {
    name: string;
    accountType: AccountType;
  };
  ownedByMe: boolean;
  likeCount: number;
  likedByMe: boolean;
  comments: {
    id: string;
    body: string;
    author: string;
    createdAt: string;
    ownedByMe: boolean;
  }[];
};

export type Pagination = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

export type PlatformStatistics = {
  periodDays: number;
  petViews: number;
  favoritesAdded: number;
  petsAdopted: number;
};

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: "same-origin",
  });
  if (response.status === 204) return undefined as T;
  const payload = (await response.json()) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed (${response.status}).`);
  }
  return payload;
}
