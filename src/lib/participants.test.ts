import { describe, expect, it } from "vitest";

import { PARTICIPANT_IDS, parseParticipantId } from "./participants";

describe("participant IDs", () => {
  it("has 15 fixed IDs, P01–P15", () => {
    expect(PARTICIPANT_IDS).toHaveLength(15);
    expect(PARTICIPANT_IDS[0]).toBe("P01");
    expect(PARTICIPANT_IDS[14]).toBe("P15");
  });

  it("normalizes what participants type", () => {
    for (const input of ["P03", "p03", "p3", "3", " P03 ", "003"]) expect(parseParticipantId(input)).toBe("P03");
    expect(parseParticipantId("P15")).toBe("P15");
  });

  it("rejects IDs outside the list", () => {
    for (const input of ["", "P00", "P16", "P100", "X01", "P0 1", "1e1", null, 3]) {
      expect(parseParticipantId(input)).toBeNull();
    }
  });

});
