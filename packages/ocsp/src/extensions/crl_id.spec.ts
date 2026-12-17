import { AsnParser, AsnSerializer } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { describe, expect, it } from "vitest";

import { CrlID } from "@peculiar/asn1-ocsp";

describe("CrlID", () => {
  const crlId = new CrlID({
    crlUrl: "http://crl.example.com/ca.crl",
    crlNum: new Uint8Array([0x01, 0x02]).buffer,
    crlTime: new Date("2026-12-17T00:00:00.000Z"),
  });

  // SEQUENCE {
  //   [0] EXPLICIT IA5String "http://crl.example.com/ca.crl",
  //   [1] EXPLICIT INTEGER 0x0102,
  //   [2] EXPLICIT GeneralizedTime 20261217000000Z }
  const expectedCrlIdHex = ["303a", "a01f161d687474703a2f2f63726c2e6578616d706c652e636f6d2f63612e63726c", "a10402020102", "a211180f32303236313231373030303030305a"].join("");

  it("serializes all fields", () => {
    const serialized = AsnSerializer.serialize(crlId);

    expect(hex.encode(serialized)).toBe(expectedCrlIdHex);
  });

  it("parses all fields", () => {
    const parsed = AsnParser.parse(hex.decode(expectedCrlIdHex), CrlID);

    expect(parsed).toStrictEqual(crlId);
  });
});
