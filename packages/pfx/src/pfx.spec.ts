import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { MacData } from "./mac_data";
import { PFX } from "./pfx";

describe("PFX", () => {
  // SEQUENCE { INTEGER 3, SEQUENCE { OBJECT IDENTIFIER data, [0] { OCTET STRING { SEQUENCE {} } } } }
  const withoutMac = "3016020103301106092a864886f70d010701a00404023000";
  // same, followed by MacData { DigestInfo { sha256, NULL, 0x01 }, OCTET STRING 0x02, INTEGER 2048 }
  const withMac = "3033020103301106092a864886f70d010701a00404023000301b3012300d0609608648016503040201050004010104010202020800";

  it("omits macData when it is not set", () => {
    const pfx = AsnConvert.parse(hex.decode(withoutMac), PFX);

    expect(pfx.macData).toBeUndefined();
    expect(hex.encode(AsnConvert.serialize(pfx))).toBe(withoutMac);
  });

  it("round-trips macData", () => {
    const pfx = AsnConvert.parse(hex.decode(withMac), PFX);

    expect(pfx.macData).toBeInstanceOf(MacData);
    expect(hex.encode(AsnConvert.serialize(pfx))).toBe(withMac);
  });
});
