import { IssuerAndSerialNumber } from "@peculiar/asn1-cms";
import { AsnConvert } from "@peculiar/asn1-schema";
import { Name, SubjectKeyIdentifier } from "@peculiar/asn1-x509";
import { hex } from "@peculiar/utils/encoding";
import { describe, expect, it } from "vitest";

import { EntityIdentifier } from "./ml_expansion_history";

describe("EntityIdentifier", () => {
  describe("issuerAndSerialNumber", () => {
    const issuerAndSerialNumber = new IssuerAndSerialNumber({ issuer: new Name(), serialNumber: new Uint8Array([0x01]).buffer });
    const entityIdentifier = new EntityIdentifier(issuerAndSerialNumber);

    const expectedEntityIdentifierHex = [
      "3005", // SEQUENCE
      "3000", // issuer
      "020101", // serialNumber
    ].join("");

    it("parses", () => {
      const parsed = AsnConvert.parse(hex.decode(expectedEntityIdentifierHex), EntityIdentifier);

      expect(parsed.issuerAndSerialNumber).toStrictEqual(issuerAndSerialNumber);
      expect(parsed.subjectKeyIdentifier).toBeUndefined();
    });

    it("serializes", () => {
      const serialized = AsnConvert.serialize(entityIdentifier);

      expect(hex.encode(serialized)).toBe(expectedEntityIdentifierHex);
    });
  });

  describe("subjectKeyIdentifier", () => {
    const subjectKeyIdentifier = new SubjectKeyIdentifier([0x01, 0x02]);
    const entityIdentifier = new EntityIdentifier(subjectKeyIdentifier);

    const expectedEntityIdentifierHex = "04020102";

    it("parses", () => {
      const parsed = AsnConvert.parse(hex.decode(expectedEntityIdentifierHex), EntityIdentifier);

      expect(parsed.subjectKeyIdentifier).toStrictEqual(subjectKeyIdentifier);
      expect(parsed.issuerAndSerialNumber).toBeUndefined();
    });

    it("serializes", () => {
      const serialized = AsnConvert.serialize(entityIdentifier);

      expect(hex.encode(serialized)).toBe(expectedEntityIdentifierHex);
    });
  });

  it("rejects a value matching no alternative", () => {
    // an INTEGER
    expect(() => AsnConvert.parse(hex.decode("020101"), EntityIdentifier)).toThrow("Data does not match to EntityIdentifier ASN1 schema");
  });
});
