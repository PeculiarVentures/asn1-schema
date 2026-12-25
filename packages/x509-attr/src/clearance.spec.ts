import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { ClassListFlags } from "./class_list";
import { Clearance } from "./clearance";
import { SecurityCategory } from "./security_category";

describe("Clearance", () => {
  // SEQUENCE { OBJECT IDENTIFIER 1.2.3.4 }
  const policyOnly = "300506032a0304";
  // SEQUENCE { OBJECT IDENTIFIER 1.2.3.4, BIT STRING 00010 }
  const withoutCategories = "300906032a030403020410";
  // same, followed by SET { SEQUENCE { [0] 1.2.3.5, [1] { UTF8String "test" } } }
  const withCategories = "301a06032a030403020410310f300d80032a0305a1060c0474657374";

  it("parses and serializes default classList", () => {
    const clearance = AsnConvert.parse(hex.decode(policyOnly), Clearance);

    expect(clearance.classList.toNumber()).toBe(ClassListFlags.unclassified);
    expect(clearance.securityCategories).toBeUndefined();
    expect(hex.encode(AsnConvert.serialize(clearance))).toBe(policyOnly);
  });

  it("round-trips without securityCategories", () => {
    const clearance = AsnConvert.parse(hex.decode(withoutCategories), Clearance);

    expect(clearance.classList.toNumber()).toBe(ClassListFlags.confidential);
    expect(clearance.securityCategories).toBeUndefined();
    expect(hex.encode(AsnConvert.serialize(clearance))).toBe(withoutCategories);
  });

  it("round-trips securityCategories with an EXPLICIT value", () => {
    const clearance = AsnConvert.parse(hex.decode(withCategories), Clearance);

    expect(clearance.securityCategories?.length).toBe(1);
    const [category] = clearance.securityCategories!;
    expect(category).toBeInstanceOf(SecurityCategory);
    expect(category.type).toBe("1.2.3.5");
    expect(hex.encode(category.value)).toBe("0c0474657374");
    expect(hex.encode(AsnConvert.serialize(clearance))).toBe(withCategories);
  });
});
