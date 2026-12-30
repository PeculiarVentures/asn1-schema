import { AsnParser, AsnSerializer, OctetString } from "@peculiar/asn1-schema";
import { AlgorithmIdentifier } from "@peculiar/asn1-x509";
import { id_sha256, id_sha512 } from "@peculiar/asn1-rsa";
import { describe, expect, it } from "vitest";
import { ESSCertIDv2, SigningCertificateV2 } from "./signing_certificate";

const toHex = (data: ArrayBuffer): string => Buffer.from(data).toString("hex");

describe("SigningCertificateV2", () => {
  it("parses a certificate ID without hashAlgorithm", () => {
    // Signed attribute of an RFC 3161 token made with `openssl ts -reply` and `ess_cert_id_alg = sha256`
    const hex = "3026302430220420d29b5a075d7667b94b60fa9925a7c6fb02b0aa43475ab5c825e02aefa0275276";

    const value = AsnParser.parse(Buffer.from(hex, "hex"), SigningCertificateV2);

    expect(value.certs).toHaveLength(1);
    expect(value.certs[0].hashAlgorithm).toBeUndefined();
    expect(toHex(value.certs[0].certHash.buffer)).toBe("d29b5a075d7667b94b60fa9925a7c6fb02b0aa43475ab5c825e02aefa0275276");
    expect(toHex(AsnSerializer.serialize(value))).toBe(hex);
  });

  it("omits hashAlgorithm when it is the default SHA-256", () => {
    const value = new ESSCertIDv2({
      hashAlgorithm: new AlgorithmIdentifier({ algorithm: id_sha256 }),
      certHash: new OctetString([1, 2]),
    });

    expect(toHex(AsnSerializer.serialize(value))).toBe("300404020102");
  });

  it("keeps another hashAlgorithm", () => {
    const value = new ESSCertIDv2({
      hashAlgorithm: new AlgorithmIdentifier({ algorithm: id_sha512 }),
      certHash: new OctetString([1, 2]),
    });

    const parsed = AsnParser.parse(AsnSerializer.serialize(value), ESSCertIDv2);

    expect(parsed.hashAlgorithm?.algorithm).toBe(id_sha512);
    expect(toHex(parsed.certHash.buffer)).toBe("0102");
  });
});
