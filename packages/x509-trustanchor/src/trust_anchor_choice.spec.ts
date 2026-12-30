import { AlgorithmIdentifier, Certificate, KeyIdentifier, SubjectPublicKeyInfo, TBSCertificate, Validity } from "@peculiar/asn1-x509";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { describe, expect, it } from "vitest";

import { TrustAnchorChoice } from "./trust_anchor_choice";
import { TrustAnchorInfo } from "./trust_anchor_info";

describe("TrustAnchorChoice", () => {
  const algorithm = new AlgorithmIdentifier({ algorithm: "1.2.3" });
  const publicKey = new SubjectPublicKeyInfo({ algorithm, subjectPublicKey: new Uint8Array([0xff]).buffer });
  const tbsCertificate = new TBSCertificate({
    serialNumber: new Uint8Array([0x01]).buffer,
    signature: algorithm,
    validity: new Validity({ notBefore: new Date("2026-01-01T00:00:00Z"), notAfter: new Date("2027-01-01T00:00:00Z") }),
    subjectPublicKeyInfo: publicKey,
  });

  const tbsCertificateHex = [
    "3039", // SEQUENCE
    "020101", // serialNumber
    "300406022a03", // signature
    "3000", // issuer
    "301e170d3236303130313030303030305a170d3237303130313030303030305a", // validity
    "3000", // subject
    "300a300406022a03030200ff", // subjectPublicKeyInfo
  ].join("");

  describe("certificate", () => {
    const trustAnchorChoice = new TrustAnchorChoice(
      new Certificate({
        tbsCertificate,
        signatureAlgorithm: algorithm,
        signatureValue: new Uint8Array([0xff]).buffer,
      }),
    );

    const expectedTrustAnchorChoiceHex = [
      "3045", // SEQUENCE
      tbsCertificateHex,
      "300406022a03", // signatureAlgorithm
      "030200ff", // signatureValue
    ].join("");

    it("parses", () => {
      const parsed = AsnConvert.parse(hex.decode(expectedTrustAnchorChoiceHex), TrustAnchorChoice);

      expect(parsed.certificate).toBeInstanceOf(Certificate);
      expect(parsed.tbsCert).toBeUndefined();
      expect(parsed.taInfo).toBeUndefined();
    });

    it("serializes", () => {
      const serialized = AsnConvert.serialize(trustAnchorChoice);

      expect(hex.encode(serialized)).toBe(expectedTrustAnchorChoiceHex);
    });
  });

  describe("tbsCert", () => {
    const trustAnchorChoice = new TrustAnchorChoice(tbsCertificate);

    // [1] EXPLICIT TBSCertificate
    const expectedTrustAnchorChoiceHex = `a13b${tbsCertificateHex}`;

    it("parses", () => {
      const parsed = AsnConvert.parse(hex.decode(expectedTrustAnchorChoiceHex), TrustAnchorChoice);

      expect(parsed.certificate).toBeUndefined();
      expect(parsed.tbsCert).toBeInstanceOf(TBSCertificate);
      expect(parsed.taInfo).toBeUndefined();
    });

    it("serializes", () => {
      const serialized = AsnConvert.serialize(trustAnchorChoice);

      expect(hex.encode(serialized)).toBe(expectedTrustAnchorChoiceHex);
    });
  });

  describe("taInfo", () => {
    const trustAnchorChoice = new TrustAnchorChoice(
      new TrustAnchorInfo({
        pubKey: publicKey,
        keyId: new KeyIdentifier([0x01, 0x02]),
      }),
    );

    const expectedTrustAnchorChoiceHex = [
      "a212", // [2] EXPLICIT
      "3010", // SEQUENCE
      "300a300406022a03030200ff", // pubKey
      "04020102", // keyId
    ].join("");

    it("parses", () => {
      const parsed = AsnConvert.parse(hex.decode(expectedTrustAnchorChoiceHex), TrustAnchorChoice);

      expect(parsed.certificate).toBeUndefined();
      expect(parsed.tbsCert).toBeUndefined();
      expect(parsed.taInfo).toBeInstanceOf(TrustAnchorInfo);
    });

    it("serializes", () => {
      const serialized = AsnConvert.serialize(trustAnchorChoice);

      expect(hex.encode(serialized)).toBe(expectedTrustAnchorChoiceHex);
    });
  });

  it("rejects a value matching no alternative", () => {
    // [3] instead of [1] or [2]
    expect(() => AsnConvert.parse(hex.decode("a3023000"), TrustAnchorChoice)).toThrow("Data does not match to TrustAnchorChoice ASN1 schema");
  });
});
