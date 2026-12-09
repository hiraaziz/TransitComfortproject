import { describe, expect, it } from "vitest";

import { closestModels, computeStats, toCsv, type ResultRow } from "./analysis";

const row = (actual: number, fuzzy: number, weighted: number, equalWeighted: number, participantId = "p1"): ResultRow => ({
  createdAt: "2026-12-01T10:00:00Z",
  completedAt: "2026-12-01T10:45:00Z",
  participantId,
  crowding: 5,
  noise: 5,
  temperatureC: 21,
  thermalRating: null,
  seating: "seated",
  duration: 45,
  conditionsChanged: false,
  actual,
  predictions: { fuzzy, weighted, equalWeighted },
});

describe("computeStats", () => {
  it("returns null without journeys", () => {
    expect(computeStats([])).toBeNull();
  });

  it("computes MAE, RMSE, bias and the best model", () => {
    const stats = computeStats([row(6, 7, 4, 5, "a"), row(4, 3, 6, 4, "b"), row(8, 8, 5, 6, "a")])!;
    const by = Object.fromEntries(stats.models.map((m) => [m.key, m]));

    expect(stats.journeys).toBe(3);
    expect(stats.participants).toBe(2);
    expect(by.fuzzy.mae).toBeCloseTo(2 / 3); // errors +1, −1, 0
    expect(by.weighted.mae).toBeCloseTo(7 / 3); // errors −2, +2, −3
    expect(by.equalWeighted.mae).toBeCloseTo(1); // errors −1, 0, −2
    expect(by.fuzzy.rmse).toBeCloseTo(Math.sqrt(2 / 3));
    expect(by.fuzzy.bias).toBeCloseTo(0);
    expect(by.weighted.bias).toBeCloseTo(-1);
    expect(stats.best).toEqual(["fuzzy"]);
  });

  it("counts closest wins and ties", () => {
    const stats = computeStats([row(6, 7, 4, 5), row(4, 3, 6, 4), row(8, 8, 5, 6)])!;
    const by = Object.fromEntries(stats.models.map((m) => [m.key, m]));
    // Journey 1: fuzzy and equal-weight tie (|1|); 2: equal-weight; 3: fuzzy
    expect(closestModels(row(6, 7, 4, 5))).toEqual(["fuzzy", "equalWeighted"]);
    expect(by.fuzzy.closestCount).toBe(1);
    expect(by.equalWeighted.closestCount).toBe(1);
    expect(by.weighted.closestCount).toBe(0);
    expect(stats.tiedCount).toBe(1);
  });

  it("reports ties for the best model", () => {
    expect(computeStats([row(5, 6, 4, 5)])!.best).toEqual(["equalWeighted"]);
    expect(computeStats([row(5, 6, 4, 7)])!.best).toEqual(["fuzzy", "weighted"]);
  });
});

describe("toCsv", () => {
  it("writes a header and one line per journey with absolute errors", () => {
    const lines = toCsv([row(6, 7.5, 4, 5)]).split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("actual_discomfort,fuzzy_prediction,weighted_prediction,equal_weighted_prediction");
    expect(lines[1].endsWith(",6,7.5,4,5,1.5000,2.0000,1.0000")).toBe(true);
  });
});
