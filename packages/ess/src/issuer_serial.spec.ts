import { id_sha512 } from "@peculiar/asn1-rsa";
import { AsnParser, AsnSerializer, OctetString } from "@peculiar/asn1-schema";
import { AlgorithmIdentifier, GeneralName, GeneralNames } from "@peculiar/asn1-x509";
import { hex } from "@peculiar/utils/encoding";
import { describe, expect, it } from "vitest";
import { ESSCertID, ESSCertIDv2, IssuerSerial } from "./signing_certificate";

describe("IssuerSerial", () => {
  const issuer = new GeneralNames([new GeneralName({ dNSName: "a" })]);
  const signedSerial = "0080";
  const signedSerialDer = "3009300382016102020080";
  // Each SEQUENCE contains GeneralNames { dNSName "a" } followed by the INTEGER.
  const cases = [
    ["small serial number", "2a", "3008300382016102012a"],
    ["16-byte serial number", "0123456789abcdef0123456789abcdef", "3017300382016102100123456789abcdef0123456789abcdef"],
    ["serial number with a leading sign octet", signedSerial, signedSerialDer],
  ];

  it.each(cases)("serializes a %s as an INTEGER", (_, serial, der) => {
    const value = new IssuerSerial({ issuer, serialNumber: Uint8Array.from(hex.decode(serial)).buffer });

    expect(hex.encode(AsnSerializer.serialize(value))).toBe(der);
  });

  it.each(cases)("parses and round trips a %s", (_, serial, der) => {
    const value = AsnParser.parse(hex.decode(der), IssuerSerial);

    expect(value.serialNumber).toBeInstanceOf(ArrayBuffer);
    expect(hex.encode(value.serialNumber)).toBe(serial);
    expect(hex.encode(AsnSerializer.serialize(value))).toBe(der);
  });

  const issuerSerial = new IssuerSerial({ issuer, serialNumber: Uint8Array.from(hex.decode(signedSerial)).buffer });

  it.each([
    ["ESSCertID", ESSCertID, new ESSCertID({ certHash: new OctetString(20), issuerSerial }), `30210414${"00".repeat(20)}${signedSerialDer}`],
    [
      "ESSCertIDv2",
      ESSCertIDv2,
      new ESSCertIDv2({ hashAlgorithm: new AlgorithmIdentifier({ algorithm: id_sha512 }), certHash: new OctetString(64), issuerSerial }),
      `305a300b06096086480165030402030440${"00".repeat(64)}${signedSerialDer}`,
    ],
  ] as const)("round trips an IssuerSerial in %s", (_, type, value, der) => {
    expect(hex.encode(AsnSerializer.serialize(value))).toBe(der);

    const parsed = AsnParser.parse(hex.decode(der), type);

    expect(parsed.issuerSerial?.serialNumber).toBeInstanceOf(ArrayBuffer);
    expect(parsed.issuerSerial?.serialNumber).toEqual(issuerSerial.serialNumber);
    expect(hex.encode(AsnSerializer.serialize(parsed))).toBe(der);
  });
});
