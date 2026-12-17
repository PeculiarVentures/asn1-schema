import { AsnParser, AsnSerializer, OctetString } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { describe, expect, it } from "vitest";

import { Extension, id_ce_noRevAvail, NoRevAvail } from "@peculiar/asn1-x509";

describe("NoRevAvail", () => {
  // SEQUENCE { OID 2.5.29.56, OCTET STRING { NULL } }, critical FALSE is omitted (DEFAULT)
  const expectedExtensionHex = "30090603551d3804020500";
  // NULL
  const expectedNoRevAvailHex = "0500";

  const noRevAvail = new NoRevAvail();
  const extension = new Extension({
    extnID: id_ce_noRevAvail,
    critical: false,
    extnValue: new OctetString(AsnSerializer.serialize(noRevAvail)),
  });

  it("has the id-ce-noRevAvail object identifier", () => {
    expect(id_ce_noRevAvail).toBe("2.5.29.56");
  });

  it("serializes to NULL", () => {
    const serialized = AsnSerializer.serialize(noRevAvail);

    expect(hex.encode(serialized)).toBe(expectedNoRevAvailHex);
  });

  it("parses NULL", () => {
    const parsed = AsnParser.parse(hex.decode(expectedNoRevAvailHex), NoRevAvail);

    expect(parsed).toStrictEqual(noRevAvail);
  });

  it("rejects a value other than NULL", () => {
    expect(() => AsnParser.parse(hex.decode("0101ff"), NoRevAvail)).toThrow();
  });

  it("serializes as a non-critical Extension", () => {
    const serialized = AsnSerializer.serialize(extension);

    expect(hex.encode(serialized)).toBe(expectedExtensionHex);
  });

  it("parses a non-critical Extension", () => {
    const parsed = AsnParser.parse(hex.decode(expectedExtensionHex), Extension);

    expect(AsnParser.parse(parsed.extnValue, NoRevAvail)).toStrictEqual(noRevAvail);
    expect(parsed.extnID).toBe(id_ce_noRevAvail);
    expect(parsed.critical).toBe(false);
  });
});
