import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { RecipientInfo } from "./recipient_info";

describe("PasswordRecipientInfo", () => {
  // RecipientInfo from `openssl cms -encrypt -pwri_password secret -aes256`
  const pwri =
    "a38180020100a01b06092a864886f70d01050c300e0408a648ae11d3cc72e802020800302c060b2a864886f70d0109100309301d060960864801650304012a0410f4dbdb52404ad651cba76482fd112db20430af7fab5cb8d680ae52215a88d47b9dff44540375b68c14b270a3fcbf4775a55bd406fe2af2b9aea1cba0db832579433b";

  it("round-trips keyDerivationAlgorithm with an IMPLICIT tag", () => {
    const recipient = AsnConvert.parse(hex.decode(pwri), RecipientInfo);

    expect(recipient.pwri?.keyDerivationAlgorithm?.algorithm).toBe("1.2.840.113549.1.5.12");
    expect(recipient.pwri?.keyEncryptionAlgorithm.algorithm).toBe("1.2.840.113549.1.9.16.3.9");
    expect(recipient.pwri?.encryptedKey.byteLength).toBe(48);
    expect(hex.encode(AsnConvert.serialize(recipient))).toBe(pwri);
  });
});
