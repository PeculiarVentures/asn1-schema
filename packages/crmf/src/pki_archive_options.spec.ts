import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { PKIArchiveOptions } from "./registration_types";

describe("PKIArchiveOptions", () => {
  // [0] { SEQUENCE { BIT STRING 0102 } }
  const encryptedValue = "a00730050303000102";
  // [0] { [0] { INTEGER 0, SET {}, SEQUENCE { data, SEQUENCE { aes128-CBC } } } }
  const envelopedData = "a021a01f0201003100301806092a864886f70d010701300b0609608648016503040102";

  // EncryptedKey is a CHOICE, so its [0] tag is EXPLICIT (X.680, 31.2.7)
  it("round-trips encryptedPrivKey with encryptedValue", () => {
    const options = AsnConvert.parse(hex.decode(encryptedValue), PKIArchiveOptions);

    expect(hex.encode(options.encryptedPrivKey!.encryptedValue!.encValue)).toBe("0102");
    expect(options.encryptedPrivKey?.envelopedData).toBeUndefined();
    expect(hex.encode(AsnConvert.serialize(options))).toBe(encryptedValue);
  });

  it("round-trips encryptedPrivKey with envelopedData", () => {
    const options = AsnConvert.parse(hex.decode(envelopedData), PKIArchiveOptions);

    expect(options.encryptedPrivKey?.encryptedValue).toBeUndefined();
    expect(options.encryptedPrivKey?.envelopedData?.encryptedContentInfo.contentType).toBe("1.2.840.113549.1.7.1");
    expect(hex.encode(AsnConvert.serialize(options))).toBe(envelopedData);
  });
});
