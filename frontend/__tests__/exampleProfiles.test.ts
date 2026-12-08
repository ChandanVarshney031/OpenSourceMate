import {
  EXAMPLE_PROFILES,
  validateExampleProfiles,
  type ExampleProfile,
} from "../data/exampleProfiles";

describe("EXAMPLE_PROFILES data registry (#523)", () => {
  it("contains a valid curated list of public developers and organizations", () => {
    expect(EXAMPLE_PROFILES.length).toBeGreaterThanOrEqual(3);
    expect(validateExampleProfiles(EXAMPLE_PROFILES)).toEqual([]);

    const kinds = new Set(EXAMPLE_PROFILES.map((item) => item.kind));
    expect(kinds.has("developer")).toBe(true);
    expect(kinds.has("organization")).toBe(true);
  });

  it("rejects empty lists, duplicate usernames, invalid syntax, and missing descriptions", () => {
    expect(validateExampleProfiles([])).toEqual([
      "EXAMPLE_PROFILES must contain at least one example entry.",
    ]);

    const invalidEntries: ExampleProfile[] = [
      {
        username: "octocat",
        label: "The Octocat",
        kind: "developer",
        description: "Valid entry",
      },
      {
        username: "OCTOCAT",
        label: "Duplicate",
        kind: "developer",
        description: "Duplicate handle",
      },
      {
        username: "-bad--user",
        label: "Bad Handle",
        kind: "developer",
        description: "",
      },
    ];

    const errors = validateExampleProfiles(invalidEntries);
    expect(errors.some((e) => e.includes("Duplicate example username"))).toBe(true);
    expect(errors.some((e) => e.includes("invalid GitHub username syntax"))).toBe(true);
    expect(errors.some((e) => e.includes("short description"))).toBe(true);
  });
});
