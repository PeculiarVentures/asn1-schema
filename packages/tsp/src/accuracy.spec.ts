import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { Accuracy } from "./accuracy";

describe("Accuracy", () => {
  it.each([
    ["millis only", "3003800164", { millis: 100 }],
    ["micros only", "3003810164", { micros: 100 }],
    ["seconds only", "3003020101", { seconds: 1 }],
    ["zero seconds", "3003020100", { seconds: 0 }],
    ["all fields", "3009020101800102810103", { seconds: 1, millis: 2, micros: 3 }],
  ])("round-trips %s", (_, encoded, fields) => {
    const accuracy = AsnConvert.parse(hex.decode(encoded), Accuracy);

    expect(accuracy).toMatchObject(fields);
    expect(accuracy.seconds).toBe("seconds" in fields ? fields.seconds : undefined);
    expect(hex.encode(AsnConvert.serialize(accuracy))).toBe(encoded);
    expect(hex.encode(AsnConvert.serialize(new Accuracy(fields)))).toBe(encoded);
  });
});
