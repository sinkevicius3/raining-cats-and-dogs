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
        ],
        responses: { "200": { description: "Pet listings" } },
      },
      post: {
        tags: ["Pets"],
        summary: "Create a pet listing for the signed-in account",
        security: [{ cookieAuth: [] }],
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
    "/favorites": {
      get: {
        tags: ["Favorites"],
        summary: "List saved pet IDs for the signed-in account",
        security: [{ cookieAuth: [] }],
        responses: { "200": { description: "Saved pets" } },
      },
    },
    "/community/posts": {
      get: { tags: ["Community"], summary: "List community posts and comments", responses: { "200": { description: "Community feed" } } },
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
  },
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: "connect.sid" },
    },
    schemas: {
      Registration: {
        type: "object",
        required: ["accountType", "firstName", "lastName", "email", "password", "city", "phone"],
        properties: {
          accountType: { type: "string", enum: ["personal", "shelter"] },
          firstName: { type: "string" },
          lastName: { type: "string" },
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 8 },
          city: { type: "string" },
          phone: { type: "string" },
          shelterName: { type: "string" },
          shelterAddress: { type: "string" },
          shelterPhone: { type: "string" },
        },
      },
    },
  },
};
