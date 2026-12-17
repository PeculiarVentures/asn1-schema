import { describe, expect, it } from "vitest";

import { id_on, id_on_SmtpUTF8Mailbox } from "@peculiar/asn1-x509";

describe("Object Identifiers", () => {
  describe("SmtpUTF8Mailbox", () => {
    it("has the expected OID values", () => {
      expect(id_on).toBe("1.3.6.1.5.5.7.8");
      expect(id_on_SmtpUTF8Mailbox).toBe("1.3.6.1.5.5.7.8.9");
    });
  });
});
