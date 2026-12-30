import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { IetfAttrSyntax } from "./ietf_attr_syntax";

describe("IetfAttrSyntax", () => {
  it.each([
    // SEQUENCE { SEQUENCE { OCTET STRING 0102, OBJECT IDENTIFIER 1.2.3.4, UTF8String "test" } }
    ["without policyAuthority", "3011300f0402010206032a03040c0474657374", undefined],
    // same, preceded by [0] { [2] "test" }
    ["with policyAuthority", "3019a006820474657374300f0402010206032a03040c0474657374", "test"],
  ])("round-trips values %s", (_, encoded, authority) => {
    const syntax = AsnConvert.parse(hex.decode(encoded), IetfAttrSyntax);

    expect(syntax.policyAuthority?.[0].dNSName).toBe(authority);
    expect(syntax.values.length).toBe(3);
    expect(hex.encode(syntax.values[0].octets!)).toBe("0102");
    expect(syntax.values[1].oid).toBe("1.2.3.4");
    expect(syntax.values[2].string).toBe("test");
    expect(hex.encode(AsnConvert.serialize(syntax))).toBe(encoded);
  });
});
