import { describe, expect, it } from "vitest";
import { AsnConvert, AsnOctetStringConverter } from "@peculiar/asn1-schema";
import { AlgorithmIdentifier } from "@peculiar/asn1-x509";
import { RsaEsOaepParams, id_md5, id_sha1 } from "../index";

describe("RSAES-OAEP params", () => {
  it("serialize default", () => {
    const params = new RsaEsOaepParams();

    const der = AsnConvert.serialize(params);
    expect(Buffer.from(der).toString("hex")).toBe("3000");
  });

  it("uses an empty label by default", () => {
    const params = AsnConvert.parse(Buffer.from("3000", "hex"), RsaEsOaepParams);

    // OCTET STRING (0 byte)
    expect(Buffer.from(params.pSourceAlgorithm.parameters!).toString("hex")).toBe("0400");
  });

  it("keeps a label that is the SHA-1 hash of an empty string", () => {
    const hex = "3025a223302106092a864886f70d0101090414da39a3ee5e6b4b0d3255bfef95601890afd80709";

    const params = AsnConvert.parse(Buffer.from(hex, "hex"), RsaEsOaepParams);

    expect(Buffer.from(AsnConvert.serialize(params)).toString("hex")).toBe(hex);
  });

  it("serialize hash:md5 ", () => {
    const params = new RsaEsOaepParams({
      hashAlgorithm: new AlgorithmIdentifier({
        algorithm: id_md5,
        parameters: null,
      }),
      maskGenAlgorithm: new AlgorithmIdentifier({
        algorithm: id_sha1,
        parameters: AsnConvert.serialize(
          new AlgorithmIdentifier({
            algorithm: id_sha1,
            parameters: null,
          }),
        ),
      }),
      pSourceAlgorithm: new AlgorithmIdentifier({
        algorithm: id_sha1,
        parameters: AsnConvert.serialize(AsnOctetStringConverter.toASN(new Uint8Array([1, 2, 3, 4, 5]).buffer)),
      }),
    });

    const der = AsnConvert.serialize(params);

    // SEQUENCE (3 elem)
    //   [0] (1 elem)
    //     SEQUENCE (2 elem)
    //       OBJECT IDENTIFIER 1.2.840.113549.2.5 md5 (RSADSI digestAlgorithm)
    //       NULL
    //   [1] (1 elem)
    //     SEQUENCE (2 elem)
    //       OBJECT IDENTIFIER 1.3.14.3.2.26 sha1 (OIW)
    //       SEQUENCE (2 elem)
    //         OBJECT IDENTIFIER 1.3.14.3.2.26 sha1 (OIW)
    //         NULL
    //   [2] (1 elem)
    //     SEQUENCE (2 elem)
    //       OBJECT IDENTIFIER 1.3.14.3.2.26 sha1 (OIW)
    //       OCTET STRING (5 byte) 0102030405
    expect(Buffer.from(der).toString("hex")).toBe("3038a00e300c06082a864886f70d02050500a114301206052b0e03021a300906052b0e03021a0500a210300e06052b0e03021a04050102030405");
  });
});
