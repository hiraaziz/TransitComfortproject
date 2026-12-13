import { describe, expect, it } from "vitest";

import { round4 } from "./fuzzyMath";
import {
  CENTROID_MAX,
  CENTROID_MIN,
  determineConsequent,
  discomfortLabel,
  EQUAL_WEIGHTS,
  predictFuzzy,
  predictWeighted,
  RULES,
  thermalDiscomfort,
  type JourneyConditions,
} from "./index";

const COMFORTABLE = 21; // °C, inside the comfort band

const journey = (
  crowding: number,
  noise: number,
  temperature: number,
  seating: "seated" | "standing",
  duration: number,
): JourneyConditions => ({ crowding, noise, temperature, seating, duration });

describe("fuzzy rule base", () => {
  it("has 162 unique rules", () => {
    expect(RULES).toHaveLength(162);
    const combos = new Set(RULES.map((r) => [r.crowding, r.noise, r.temperature, r.seating, r.duration].join()));
    expect(combos.size).toBe(162);
  });

  it("makes standing in normal conditions worse with duration: medium when short, high when long", () => {
    expect(determineConsequent("medium", "low", "comfortable", "standing", "short")).toBe("medium");
    expect(determineConsequent("medium", "low", "comfortable", "standing", "medium")).toBe("medium");
    expect(determineConsequent("medium", "low", "comfortable", "standing", "long")).toBe("high");
  });

  it("makes standing with high noise high when short and very high when long", () => {
    expect(determineConsequent("medium", "high", "comfortable", "standing", "short")).toBe("high");
    expect(determineConsequent("medium", "high", "comfortable", "standing", "long")).toBe("very_high");
  });

  it("makes standing in a hot train very high and in a cold train high", () => {
    expect(determineConsequent("low", "low", "hot", "standing", "short")).toBe("very_high");
    expect(determineConsequent("low", "low", "cold", "standing", "short")).toBe("high");
  });

  it("makes heat or cold alone high when seated and everything else is fine", () => {
    expect(determineConsequent("low", "low", "cold", "seated", "short")).toBe("high");
    expect(determineConsequent("low", "low", "hot", "seated", "short")).toBe("high");
  });

  it("makes high noise alone medium when short and high when long (seated, everything else fine)", () => {
    expect(determineConsequent("low", "high", "comfortable", "seated", "short")).toBe("medium");
    expect(determineConsequent("low", "high", "comfortable", "seated", "long")).toBe("high");
  });
});

describe("fuzzy model", () => {
  it("rescales the centroid so scores span the full 0–10 range", () => {
    expect(CENTROID_MIN).toBeCloseTo(0.9286, 4);
    expect(CENTROID_MAX).toBeCloseTo(9.0714, 4);
    expect(predictFuzzy(journey(0, 0, COMFORTABLE, "seated", 30)).score).toBe(0);
    expect(predictFuzzy(journey(10, 10, 35, "standing", 60)).score).toBe(10);
  });

  it("keeps every score within 0–10", () => {
    for (const t of [10, 14, 17, 21, 25, 29, 35])
      for (const c of [0, 5, 10])
        for (const s of ["seated", "standing"] as const) {
          const score = predictFuzzy(journey(c, 10 - c, t, s, 45)).score;
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(10);
        }
  });

  it("rates both cold and hot trains as worse than a comfortable one", () => {
    const score = (t: number) => predictFuzzy(journey(3, 3, t, "seated", 45)).score;
    expect(score(12)).toBeGreaterThan(score(COMFORTABLE));
    expect(score(32)).toBeGreaterThan(score(COMFORTABLE));
    expect(score(20)).toBeCloseTo(score(23));
  });

  it("rates a hot crowded train at least as bad as a cold crowded one", () => {
    expect(predictFuzzy(journey(9, 3, 30, "seated", 45)).score).toBeGreaterThanOrEqual(
      predictFuzzy(journey(9, 3, 12, "seated", 45)).score,
    );
  });

  it("increases with crowding and with standing", () => {
    expect(predictFuzzy(journey(9, 5, COMFORTABLE, "standing", 45)).score).toBeGreaterThan(
      predictFuzzy(journey(1, 5, COMFORTABLE, "standing", 45)).score,
    );
    expect(predictFuzzy(journey(8, 5, COMFORTABLE, "standing", 45)).score).toBeGreaterThan(
      predictFuzzy(journey(8, 5, COMFORTABLE, "seated", 45)).score,
    );
  });

  it("rates a short crowded, noisy journey medium when seated and high when standing", () => {
    const high = ((7.5 - CENTROID_MIN) / (CENTROID_MAX - CENTROID_MIN)) * 10;
    expect(predictFuzzy(journey(9, 8, COMFORTABLE, "seated", 30)).score).toBeCloseTo(5.0);
    expect(predictFuzzy(journey(9, 8, COMFORTABLE, "standing", 30)).score).toBeCloseTo(high);
  });

  it("rates loud noise on an otherwise comfortable seated journey above 4, rising to 8 by 60 minutes", () => {
    const high = ((7.5 - CENTROID_MIN) / (CENTROID_MAX - CENTROID_MIN)) * 10;
    for (const noise of [8, 9, 10]) {
      const score = (minutes: number) => predictFuzzy(journey(2, noise, COMFORTABLE, "seated", minutes)).score;
      expect(score(30)).toBeGreaterThan(4);
      expect(score(45)).toBeGreaterThan(score(30));
      expect(score(45)).toBeLessThan(7.5);
      expect(score(60)).toBeCloseTo(high);
    }
  });

  it("rates heat (27 °C+) above 6 and cold (12 °C and below) above 5 when seated and everything else is fine", () => {
    for (const minutes of [30, 45, 60]) {
      for (const t of [27, 30, 35]) expect(predictFuzzy(journey(2, 2, t, "seated", minutes)).score).toBeGreaterThan(6);
      for (const t of [10, 12]) expect(predictFuzzy(journey(2, 2, t, "seated", minutes)).score).toBeGreaterThan(5);
    }
  });

  it("rates standing in heat (27 °C+) as (about) 10 even when everything else is fine", () => {
    for (const minutes of [30, 45, 60])
      for (const t of [27, 30, 35]) expect(predictFuzzy(journey(2, 2, t, "standing", minutes)).score).toBeGreaterThan(9.8);
    expect(predictFuzzy(journey(2, 2, 30, "standing", 30)).score).toBe(10);
    expect(predictFuzzy(journey(2, 2, 30, "standing", 60)).score).toBe(10);
  });

  it("does not penalize a long journey in comfortable conditions", () => {
    expect(predictFuzzy(journey(0, 0, COMFORTABLE, "seated", 60)).score).toBe(
      predictFuzzy(journey(0, 0, COMFORTABLE, "seated", 30)).score,
    );
  });

  it("rates crowded standing as medium on a short journey, high at 40 minutes and very high when long", () => {
    const score = (minutes: number) => predictFuzzy(journey(10, 0, COMFORTABLE, "standing", minutes)).score;
    // The "medium" and "high" output peaks (5 and 7.5) after rescaling
    const high = ((7.5 - CENTROID_MIN) / (CENTROID_MAX - CENTROID_MIN)) * 10;
    expect(score(30)).toBeCloseTo(5.0);
    expect(score(35)).toBeGreaterThan(score(30));
    expect(score(40)).toBeGreaterThan(score(35));
    expect(score(40)).toBeCloseTo(high);
    expect(score(60)).toBe(10);
  });

  it("rates standing in normal conditions about 5 at 30 minutes, rising to high from 50 minutes", () => {
    const high = ((7.5 - CENTROID_MIN) / (CENTROID_MAX - CENTROID_MIN)) * 10;
    const score = (minutes: number, noise = 3, temperature = COMFORTABLE) =>
      predictFuzzy(journey(5, noise, temperature, "standing", minutes)).score;
    expect(score(30)).toBeCloseTo(5.0);
    expect(score(45)).toBeGreaterThan(score(30));
    expect(score(60)).toBeCloseTo(high);
    // High noise: high already at 30 minutes, 10 when long
    expect(score(30, 8)).toBeCloseTo(high);
    expect(score(60, 8)).toBe(10);
    // A cold or hot train: (almost) 10 already at 30 minutes
    for (const temperature of [12, 30]) expect(score(30, 3, temperature)).toBeGreaterThan(9.9);
  });

  it("reports activated rules", () => {
    // 17 °C is partly cold, partly comfortable; 45 min is partly medium, partly long
    const result = predictFuzzy(journey(8, 6, 17, "standing", 45));
    expect(result.totalActiveRules).toBe(8);
    expect(result.activeRules).toHaveLength(3);
  });

  it("rejects invalid input", () => {
    expect(() => predictFuzzy(journey(11, 5, COMFORTABLE, "seated", 45))).toThrow(RangeError);
    expect(() => predictFuzzy(journey(5, 5, COMFORTABLE, "seated", 61))).toThrow(RangeError);
    expect(() => predictFuzzy(journey(5, 5, 9, "seated", 45))).toThrow(RangeError);
    expect(() => predictFuzzy(journey(5, 5, 36, "seated", 45))).toThrow(RangeError);
    expect(() =>
      predictFuzzy({ ...journey(5, 5, COMFORTABLE, "seated", 45), seating: "lying" as never }),
    ).toThrow(RangeError);
  });
});

describe("weighted model", () => {
  it("returns 0 for the best case and 10 for the worst case", () => {
    expect(predictWeighted(journey(0, 0, COMFORTABLE, "seated", 30))).toBe(0);
    expect(predictWeighted(journey(10, 10, 35, "standing", 60))).toBe(10);
    expect(predictWeighted(journey(10, 10, 10, "standing", 60))).toBe(10);
  });

  it("converts °C to thermal discomfort with the fuzzy model's cold/hot curves", () => {
    expect(thermalDiscomfort(10)).toBe(10);
    expect(thermalDiscomfort(14)).toBe(10);
    expect(thermalDiscomfort(20)).toBe(0);
    expect(thermalDiscomfort(23)).toBe(0);
    expect(thermalDiscomfort(25)).toBeCloseTo(5);
    expect(thermalDiscomfort(27)).toBe(10);
    expect(thermalDiscomfort(35)).toBe(10);
  });

  it("rejects weights that do not sum to 1", () => {
    expect(() =>
      predictWeighted(journey(5, 5, COMFORTABLE, "seated", 45), { ...EQUAL_WEIGHTS, noise: 0.5 }),
    ).toThrow(RangeError);
  });
});

describe("helpers", () => {
  it("labels scores by the nearest category, ties going up", () => {
    expect(discomfortLabel(0)).toBe("Very low");
    expect(discomfortLabel(1.25)).toBe("Low");
    expect(discomfortLabel(6.24)).toBe("Medium");
    expect(discomfortLabel(10)).toBe("Very high");
  });

  it("rounds half to even like Python's round(x, 4)", () => {
    expect(round4(0.03125)).toBe(0.0312);
    expect(round4(0.09375)).toBe(0.0938);
    expect(round4(1.23456)).toBe(1.2346);
  });
});
