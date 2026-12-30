import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { SecurityCategories } from "./security_category";

describe("SecurityCategories", () => {
  it("parses and serializes a value with an EXPLICIT [1] tag", () => {
    // SET { SEQUENCE { [0] IMPLICIT 1.2.4, [1] { UTF8String "A" } } }
    const encoded = "310b300980022a04a1030c0141";

    const categories = AsnConvert.parse(hex.decode(encoded), SecurityCategories);

    expect(categories).toHaveLength(1);
    expect(categories[0].type).toBe("1.2.4");
    expect(hex.encode(categories[0].value!)).toBe("0c0141");
    expect(hex.encode(AsnConvert.serialize(categories))).toBe(encoded);
  });

  it("parses and serializes a NULL value", () => {
    // SET { SEQUENCE { [0] IMPLICIT 1.2.4, [1] { NULL } } }
    const encoded = "310a300880022a04a1020500";

    const categories = AsnConvert.parse(hex.decode(encoded), SecurityCategories);

    expect(categories[0].value).toBeNull();
    expect(hex.encode(AsnConvert.serialize(categories))).toBe(encoded);
  });
});
