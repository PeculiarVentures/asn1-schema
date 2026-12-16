import {
  AlgorithmIdentifier, KeyIdentifier, SubjectPublicKeyInfo,
} from "@peculiar/asn1-x509";
import { AsnConvert, AsnParser } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import {
  describe, expect, it,
} from "vitest";

import { TrustAnchorInfo } from "./trust_anchor_info";

describe("TrustAnchorInfo", () => {
  describe("taTitleLangTag", () => {
    const trustAnchorInfo = new TrustAnchorInfo({
      pubKey: new SubjectPublicKeyInfo({
        algorithm: new AlgorithmIdentifier({ algorithm: "1.2.3" }),
        subjectPublicKey: new Uint8Array([0xff]).buffer,
      }),
      keyId: new KeyIdentifier([0x01]),
      taTitle: "Test",
      taTitleLangTag: "en",
    });

    const expectedInfoHex = [
      "3019", // SEQUENCE
      "300a300406022a03030200ff", // pubKey
      "040101", // keyId
      "0c0454657374", // taTitle: UTF8String "Test"
      "8202656e", // taTitleLangTag: [2] IMPLICIT UTF8String "en"
    ].join("");

    it("serializes taTitleLangTag with an implicit tag", () => {
      const serialized = AsnConvert.serialize(trustAnchorInfo);

      expect(hex.encode(serialized)).toBe(expectedInfoHex);
    });

    it("parses taTitleLangTag with an implicit tag", () => {
      const parsed = AsnParser.parse(hex.decode(expectedInfoHex), TrustAnchorInfo);

      expect(parsed.taTitleLangTag).toBe("en");
    });
  });
});
