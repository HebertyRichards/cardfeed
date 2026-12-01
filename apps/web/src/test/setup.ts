import { vi } from "vitest";

// Next.js enforces server-only at bundle time; Vitest runs server logic directly.
vi.mock("server-only", () => ({}));
