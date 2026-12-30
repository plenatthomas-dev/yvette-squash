import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { $queryRaw: h.query } }));

import { GET } from "./route";

let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  h.query.mockReset();
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  log.mockRestore();
});

async function appel() {
  const p = GET();
  await vi.runAllTimersAsync();
  return p;
}

describe("GET /api/health", () => {
  it("200 du premier coup, sans second essai ni journal", async () => {
    h.query.mockResolvedValue([]);
    const res = await appel();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
    expect(h.query).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  });

  it("200 quand seul le premier essai échoue, et l'échec est journalisé", async () => {
    const err = new Error("connexion coupée");
    h.query.mockRejectedValueOnce(err).mockResolvedValue([]);
    const res = await appel();
    expect(res.status).toBe(200);
    expect(h.query).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("essai 1/2"), err);
  });

  it("503 après deux échecs, sans détail de l'erreur dans la réponse", async () => {
    h.query.mockRejectedValue(new Error("hôte secret"));
    const res = await appel();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false });
    expect(h.query).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledTimes(2);
  });
});
