import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Next.js enforces server-only at bundle time; Vitest runs in jsdom.
vi.mock("server-only", () => ({}));
