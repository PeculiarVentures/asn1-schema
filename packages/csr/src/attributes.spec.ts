import { AsnConvert } from "@peculiar/asn1-schema";
import { Attribute } from "@peculiar/asn1-x509";
import { describe, expect, it } from "vitest";

import { Attributes } from "./attributes";

describe("Attributes", () => {
  const value = new Uint8Array([0x04, 0x01, 0x01]).buffer;
  const attributes = new Attributes([new Attribute({ type: "2.3.4.5", values: [value] }), new Attribute({ type: "2.3.4.6", values: [value] })]);

  const expectedAttributesHex = [
    "3118", // SET OF
    "300a06035304053103040101", // Attribute 2.3.4.5
    "300a06035304063103040101", // Attribute 2.3.4.6
  ].join("");

  it("serializes Attributes as a SET OF", () => {
    const serialized = AsnConvert.serialize(attributes);

    expect(Buffer.from(serialized).toString("hex")).toBe(expectedAttributesHex);
  });

  it("parses Attributes from a SET OF", () => {
    const parsed = AsnConvert.parse(Buffer.from(expectedAttributesHex, "hex"), Attributes);

    expect(parsed).toStrictEqual(attributes);
  });
});
