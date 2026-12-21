import { AsnParser, AsnSerializer, OctetString } from "@peculiar/asn1-schema";
import { Extension } from "@peculiar/asn1-x509";
import { hex } from "@peculiar/utils/encoding";
import { describe, expect, it } from "vitest";

import { id_pkix_ocsp_nocheck, NoCheck } from "@peculiar/asn1-ocsp";

describe("NoCheck", () => {
  // SEQUENCE { OID 1.3.6.1.5.5.7.48.1.5, OCTET STRING { NULL } }
  const expectedExtensionHex = "300f06092b060105050730010504020500";
  // NULL
  const expectedNoCheckHex = "0500";

  const noCheck = new NoCheck();
  const extension = new Extension({
    extnID: id_pkix_ocsp_nocheck,
    extnValue: new OctetString(AsnSerializer.serialize(noCheck)),
  });

  it("serializes to NULL", () => {
    const serialized = AsnSerializer.serialize(noCheck);

    expect(hex.encode(serialized)).toBe(expectedNoCheckHex);
  });

  it("parses NULL", () => {
    const parsed = AsnParser.parse(hex.decode(expectedNoCheckHex), NoCheck);

    expect(parsed).toStrictEqual(noCheck);
  });

  it("rejects a value other than NULL", () => {
    expect(() => AsnParser.parse(hex.decode("0101ff"), NoCheck)).toThrow();
  });

  it("serializes as an Extension", () => {
    const serialized = AsnSerializer.serialize(extension);

    expect(hex.encode(serialized)).toBe(expectedExtensionHex);
  });

  it("parses an Extension", () => {
    const parsed = AsnParser.parse(hex.decode(expectedExtensionHex), Extension);

    expect(AsnParser.parse(parsed.extnValue, NoCheck)).toStrictEqual(noCheck);
    expect(parsed.extnID).toBe(id_pkix_ocsp_nocheck);
  });
});
