import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Home from "../src/app/page";

// Same base URL as the page, so a NEXT_PUBLIC_API_URL set by the user still passes
const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

beforeEach(() => {
  // The page polls GET /health; answer it without a running backend
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("renders the brand and the backend status", async () => {
  render(<Home />);

  expect(screen.getByText("create-fs-app", { selector: ".brand" })).toBeDefined();
  expect(await screen.findByText("connected")).toBeDefined();
  expect(fetch).toHaveBeenCalledWith(
    `${API}/health`,
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
});
