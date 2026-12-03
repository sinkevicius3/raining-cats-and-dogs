export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Raining Cats and Dogs API",
    version: "1.0.0",
    description: "API for pet listings, personal and shelter accounts, and the community.",
  },
  servers: [{ url: "/api" }],
  tags: [
    { name: "Accounts" },
    { name: "Pets" },
    { name: "Favorites" },
    { name: "Community" },
  ],
  paths: {
    "/auth/register": {
      post: {
        tags: ["Accounts"],
        summary: "Register a personal or shelter account",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/Registration" } } },
        },
        responses: { "201": { description: "Account created" }, "400": { description: "Invalid input" } },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Accounts"],
        summary: "Start a Redis-backed session",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: { email: { type: "string", format: "email" }, password: { type: "string" } },
              },
            },
          },
        },
        responses: { "200": { description: "Signed in" }, "401": { description: "Invalid credentials" } },
      },
    },
    "/auth/me": {
      get: { tags: ["Accounts"], summary: "Get the current session", responses: { "200": { description: "Current account or null" } } },
    },
    "/auth/logout": {
      post: { tags: ["Accounts"], summary: "End the current session", responses: { "204": { description: "Signed out" } } },
    },
    "/account/profile": {
      patch: {
        tags: ["Accounts"],
        summary: "Update account contact details and credentials",
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/ProfileUpdate" } } },
        },
        responses: { "200": { description: "Updated account" }, "400": { description: "Invalid profile or password" } },
      },
    },
    "/account": {
      delete: {
        tags: ["Accounts"],
        summary: "Delete an account and anonymize its community posts and comments",
        security: [{ cookieAuth: [] }],
        responses: { "204": { description: "Account deleted" } },
      },
    },
    "/account/listings": {
      get: { tags: ["Accounts"], summary: "List the signed-in user's pet listings", security: [{ cookieAuth: [] }], responses: { "200": { description: "Owned pet listings" } } },
    },
    "/account/favorites": {
      get: { tags: ["Accounts"], summary: "List the signed-in user's saved pets", security: [{ cookieAuth: [] }], responses: { "200": { description: "Saved pet listings" } } },
    },
    "/account/statistics": {
      get: { tags: ["Accounts"], summary: "Get platform-wide pet engagement totals for the last 30 days", security: [{ cookieAuth: [] }], responses: { "200": { description: "Aggregate pet views, favorite additions, and adoptions" }, "401": { description: "Sign in required" } } },
    },
    "/uploads": {
      post: {
        tags: ["Pets"],
        summary: "Upload up to ten JPG, PNG, or WebP listing photos to MongoDB GridFS (5 MB each)",
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["photos"],
                properties: { photos: { type: "array", items: { type: "string", format: "binary" }, maxItems: 10 } },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Photo references; unclaimed uploads expire after 24 hours.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["photos"],
                  properties: {
                    photos: {
                      type: "array",
                      items: { type: "string", pattern: "^/api/pet-photos/[0-9a-fA-F]{24}$" },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "Unsupported file or file too large" },
        },
      },
    },
    "/pet-photos/{photoId}": {
      get: {
        tags: ["Pets"],
        summary: "Stream a photo attached to a pet listing from MongoDB GridFS",
        parameters: [{ name: "photoId", in: "path", required: true, schema: { type: "string", pattern: "^[0-9a-fA-F]{24}$" } }],
        responses: {
          "200": { description: "Image bytes", content: { "image/jpeg": { schema: { type: "string", format: "binary" } }, "image/png": { schema: { type: "string", format: "binary" } }, "image/webp": { schema: { type: "string", format: "binary" } } } },
          "404": { description: "Photo not found or not attached to a listing" },
        },
      },
    },
    "/pets": {
      get: {
        tags: ["Pets"],
        summary: "Browse available pets",
        parameters: [
          { name: "source", in: "query", schema: { type: "string", enum: ["shelter", "gift"] } },
          { name: "species", in: "query", schema: { type: "string" } },
          { name: "city", in: "query", schema: { type: "string" } },
          { name: "minAgeMonths", in: "query", schema: { type: "integer", minimum: 0 } },
          { name: "maxAgeMonths", in: "query", schema: { type: "integer", minimum: 0 } },
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "pageSize", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 16 } },
        ],
        responses: { "200": { description: "Pet listings and pagination metadata; Redis preloads up to the first four pages for the current filters." } },
      },
      post: {
        tags: ["Pets"],
        summary: "Create a pet listing for the signed-in account",
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/PetListing" } } },
        },
        responses: { "201": { description: "Listing created" }, "401": { description: "Sign in required" } },
      },
    },
    "/pets/suggestions": {
      get: {
        tags: ["Pets"],
        summary: "Get low-attention available pets from ClickHouse analytics",
        responses: { "200": { description: "Suggested pets" }, "503": { description: "Analytics temporarily unavailable" } },
      },
    },
    "/pets/{petId}": {
      get: {
        tags: ["Pets"],
        summary: "View a pet and record a detail-view event",
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Pet listing and public contact details" }, "404": { description: "Pet not found" } },
      },
      delete: {
        tags: ["Pets"],
        summary: "Delete an owned pet listing and its uploaded photos",
        security: [{ cookieAuth: [] }],
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "204": { description: "Listing deleted" }, "404": { description: "Listing not found or not owned by caller" } },
      },
    },
    "/pets/{petId}/favorite": {
      put: {
        tags: ["Favorites"],
        summary: "Save a pet",
        security: [{ cookieAuth: [] }],
        responses: { "200": { description: "Favorite saved" }, "401": { description: "Sign in required" } },
      },
      delete: {
        tags: ["Favorites"],
        summary: "Remove a saved pet",
        security: [{ cookieAuth: [] }],
        responses: { "204": { description: "Favorite removed" } },
      },
    },
    "/pets/{petId}/status": {
      patch: {
        tags: ["Pets"],
        summary: "Mark an owned pet listing available or adopted",
        security: [{ cookieAuth: [] }],
        parameters: [{ name: "petId", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object", required: ["status"], properties: { status: { type: "string", enum: ["available", "taken"], description: "Use taken when marking the listing adopted." } } } } },
        },
        responses: { "200": { description: "Updated pet listing" }, "404": { description: "Listing not found or not owned by caller" } },
      },
    },
    "/favorites": {
      get: {
        tags: ["Favorites"],
        summary: "List saved pet IDs for the signed-in account",
        security: [{ cookieAuth: [] }],
        responses: { "200": { description: "Saved pets" } },
      },
    },
    "/community/posts": {
      get: {
        tags: ["Community"],
        summary: "List a page of community posts and comments",
        parameters: [
          { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          { name: "pageSize", in: "query", schema: { type: "integer", minimum: 1, maximum: 20, default: 4 } },
        ],
        responses: { "200": { description: "Four posts per page by default; Redis preloads up to the first four pages for the current user." } },
      },
      post: {
        tags: ["Community"],
        summary: "Create a community post",
        security: [{ cookieAuth: [] }],
        responses: { "201": { description: "Post created" }, "401": { description: "Sign in required" } },
      },
    },
    "/community/posts/{postId}/comments": {
      post: {
        tags: ["Community"],
        summary: "Comment on a post",
        security: [{ cookieAuth: [] }],
        parameters: [{ name: "postId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "201": { description: "Comment created" }, "401": { description: "Sign in required" } },
      },
    },
    "/community/posts/{postId}": {
      delete: {
        tags: ["Community"],
        summary: "Delete an owned post and its comments",
        security: [{ cookieAuth: [] }],
        parameters: [{ name: "postId", in: "path", required: true, schema: { type: "string" } }],
        responses: { "204": { description: "Post deleted" }, "404": { description: "Post not found or not owned by caller" } },
      },
    },
    "/community/posts/{postId}/comments/{commentId}": {
      delete: {
        tags: ["Community"],
        summary: "Delete an owned comment",
        security: [{ cookieAuth: [] }],
        parameters: [
          { name: "postId", in: "path", required: true, schema: { type: "string" } },
          { name: "commentId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: { "204": { description: "Comment deleted" }, "404": { description: "Comment not found or not owned by caller" } },
      },
    },
  },
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: "connect.sid" },
    },
    schemas: {
      Registration: {
        type: "object",
        required: ["accountType", "email", "password", "city", "phone"],
        properties: {
          accountType: { type: "string", enum: ["personal", "shelter"] },
          firstName: { type: "string", description: "Required for personal accounts." },
          lastName: { type: "string", description: "Required for personal accounts." },
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 8 },
          city: { type: "string" },
          phone: { type: "string" },
          shelterName: { type: "string" },
          shelterAddress: { type: "string" },
          shelterPhone: { type: "string" },
        },
      },
      PetListing: {
        type: "object",
        required: ["name", "species", "breed", "ageMonths", "city", "description", "photos"],
        properties: {
          name: { type: "string", maxLength: 80 },
          species: { type: "string", enum: ["Dog", "Cat", "Rabbit", "Other"] },
          breed: { type: "string", maxLength: 100 },
          ageMonths: { type: "integer", minimum: 0, maximum: 1200 },
          city: { type: "string", maxLength: 100 },
          description: { type: "string", maxLength: 2400 },
          photos: { type: "array", minItems: 1, maxItems: 10, description: "External HTTP(S) URLs or uploaded photo references returned by POST /uploads.", items: { type: "string", maxLength: 2000 } },
        },
      },
      ProfileUpdate: {
        type: "object",
        required: ["email", "city", "phone"],
        properties: {
          firstName: { type: "string", description: "Required for personal accounts." },
          lastName: { type: "string", description: "Required for personal accounts." },
          email: { type: "string", format: "email" },
          city: { type: "string" },
          phone: { type: "string" },
          shelterName: { type: "string" },
          shelterAddress: { type: "string" },
          shelterPhone: { type: "string" },
          currentPassword: { type: "string", description: "Required when setting newPassword." },
          newPassword: { type: "string", minLength: 8, description: "Set together with currentPassword." },
        },
      },
    },
  },
};
