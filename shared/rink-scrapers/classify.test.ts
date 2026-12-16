import { describe, expect, it } from "vitest";
import { classifySession } from "./classify";

describe("classifySession", () => {
  it.each([
    ["Stick & Puck", "stick_puck"],
    ["Stick and Puck", "stick_puck"],
    ["Stick-n-Puck", "stick_puck"],
    ["Adult Stick &amp; Puck (18+)", "stick_puck"],
    ["Open Hockey", "open_hockey"],
    ["Adult Open Hockey", "open_hockey"],
    ["Noon Hockey", "open_hockey"],
    ["Adult Pick-Up Hockey", "open_hockey"],
    ["Hockey Drop-In", "open_hockey"],
    ["Public Skating", "public_skate"],
    ["Public Skate", "public_skate"],
    ["Open Skate", "public_skate"],
    ["Family Skate", "public_skate"],
  ] as const)("%s -> %s", (title, kind) => {
    expect(classifySession(title)).toBe(kind);
  });

  it.each(["Learn to Skate", "Private Rental", "Mite Practice", "Varsity Game vs. Hendricken", "Public Skate CANCELLED", "Figure Skating Freestyle", "Zamboni"])(
    "drops %s",
    (title) => {
      expect(classifySession(title)).toBeNull();
    },
  );

  it("keeps unknown labels as other only for public-only feeds", () => {
    expect(classifySession("Holiday Session")).toBeNull();
    expect(classifySession("Holiday Session", { publicOnly: true })).toBe("other");
    expect(classifySession("Private Rental", { publicOnly: true })).toBeNull();
  });
});
