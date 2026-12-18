import { describe, expect, it } from "vitest";
import { AlgorithmIdentifier, Attribute } from "@peculiar/asn1-x509";
import { AsnConvert, AsnOctetStringConverter, OctetString } from "@peculiar/asn1-schema";
import { PrivateKeyInfo, Attributes } from "./index";

describe("PrivateKeyInfo", () => {
  const hex = "3022020100300806042a03040505000403800001a00e300c060353040531050403800002";

  it("serialize", () => {
    const obj = new PrivateKeyInfo({
      privateKeyAlgorithm: new AlgorithmIdentifier({
        algorithm: "1.2.3.4.5",
        parameters: null,
      }),
      privateKey: new OctetString([128, 0, 1]),
      attributes: new Attributes([
        new Attribute({
          type: "2.3.4.5",
          values: [AsnConvert.serialize(AsnOctetStringConverter.toASN(new Uint8Array([128, 0, 2]).buffer))],
        }),
      ]),
    });

    const der = AsnConvert.serialize(obj);
    expect(Buffer.from(der).toString("hex")).toBe(hex);
  });

  it("parse", () => {
    const obj = AsnConvert.parse(Buffer.from(hex, "hex"), PrivateKeyInfo);
    expect(obj.version).toBe(0);
    expect(obj.privateKeyAlgorithm.algorithm).toBe("1.2.3.4.5");
    expect(obj.privateKey.byteLength).toBe(3);
    expect(obj.attributes?.length).toBe(1);
  });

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
});
