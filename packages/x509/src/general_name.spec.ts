import { AsnParser, AsnSerializer } from "@peculiar/asn1-schema";
import { hex } from "@peculiar/utils/encoding";
import { describe, expect, it } from "vitest";

import { DirectoryString, EDIPartyName, GeneralName } from "@peculiar/asn1-x509";

describe("GeneralName", () => {
  describe("ediPartyName", () => {
    // [5] is IMPLICIT, [0] and [1] are EXPLICIT because DirectoryString is CHOICE

    // https://github.com/openssl/openssl/blob/0a5b2323077a27ec8abad97062008af4ffa089b5/test/v3nametest.c#L616-L625
    // [5] { [1] { UTF8String "a" } }
    const expectedPartyNameHex = "a505a1030c0161";
    const partyName = new DirectoryString({ utf8String: "a" });
    const partyNameOnly = new GeneralName({ ediPartyName: new EDIPartyName({ partyName }) });

    // https://github.com/openssl/openssl/blob/0a5b2323077a27ec8abad97062008af4ffa089b5/test/v3nametest.c#L663-L676
    // [5] { [0] { UTF8String "b" }, [1] { UTF8String "a" } }
    const expectedPartyNameFullHex = "a50aa0030c0162a1030c0161";
    const nameAssigner = new DirectoryString({ utf8String: "b" });
    const partyNameFull = new GeneralName({ ediPartyName: new EDIPartyName({ nameAssigner, partyName }) });

    it("serializes partyName only", () => {
      const serialized = AsnSerializer.serialize(partyNameOnly);

      expect(hex.encode(serialized)).toBe(expectedPartyNameHex);
    });

    it("parses partyName only", () => {
      const parsed = AsnParser.parse(hex.decode(expectedPartyNameHex), GeneralName);

      expect(parsed).toStrictEqual(partyNameOnly);
    });

    it("serializes nameAssigner and partyName", () => {
      const serialized = AsnSerializer.serialize(partyNameFull);

      expect(hex.encode(serialized)).toBe(expectedPartyNameFullHex);
    });

    it("parses nameAssigner and partyName", () => {
      const parsed = AsnParser.parse(hex.decode(expectedPartyNameFullHex), GeneralName);

      expect(parsed).toStrictEqual(partyNameFull);
    });
  });
});
