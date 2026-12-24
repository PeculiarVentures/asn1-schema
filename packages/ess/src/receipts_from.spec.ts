import { AsnParser, AsnSerializer } from "@peculiar/asn1-schema";
import { GeneralName, GeneralNames } from "@peculiar/asn1-x509";
import { describe, expect, it } from "vitest";
import { ReceiptsFrom } from "./receipts_from";
import { AllOrFirstTier } from "./types";

describe("ReceiptsFrom", () => {
  const receiptList = [new GeneralNames([new GeneralName({ dNSName: "example.com" })])];

  it("serializes the default allReceipts alternative", () => {
    const value = new ReceiptsFrom();

    expect(value.allOrFirstTier).toBe(AllOrFirstTier.allReceipts);
    expect(value.receiptList).toBeUndefined();
    expect(Buffer.from(AsnSerializer.serialize(value)).toString("hex")).toBe("800100");
  });

  it("serializes a supplied receiptList alternative", () => {
    const value = new ReceiptsFrom({ receiptList });

    expect(Buffer.from(AsnSerializer.serialize(value)).toString("hex")).toBe("a10f300d820b6578616d706c652e636f6d");
    expect(value.allOrFirstTier).toBeUndefined();
  });

  it("serializes a supplied firstTierRecipients alternative", () => {
    const value = new ReceiptsFrom({ allOrFirstTier: AllOrFirstTier.firstTierRecipients });

    expect(value.receiptList).toBeUndefined();
    expect(Buffer.from(AsnSerializer.serialize(value)).toString("hex")).toBe("800101");
  });

  it.each([
    ["receiptList", { receiptList: undefined }],
    ["allOrFirstTier", { allOrFirstTier: undefined }],
  ])("uses the default alternative when %s is undefined", (_property, params) => {
    const value = new ReceiptsFrom(params);

    expect(value.allOrFirstTier).toBe(AllOrFirstTier.allReceipts);
    expect(Buffer.from(AsnSerializer.serialize(value)).toString("hex")).toBe("800100");
  });

  it("rejects both alternatives selected after default construction", () => {
    const value = new ReceiptsFrom();
    value.receiptList = receiptList;

    expect(() => AsnSerializer.serialize(value)).toThrow(/allOrFirstTier, receiptList/);
  });

  it("round trips a parsed non-empty receiptList", () => {
    const der = Buffer.from("a10f300d820b6578616d706c652e636f6d", "hex");
    const parsed = AsnParser.parse(der, ReceiptsFrom);

    expect(parsed.allOrFirstTier).toBeUndefined();
    expect(parsed.receiptList).toHaveLength(1);
    expect(parsed.receiptList![0][0].dNSName).toBe("example.com");
    expect(Buffer.from(AsnSerializer.serialize(parsed))).toEqual(der);
  });

  it("round trips a parsed allOrFirstTier value", () => {
    const der = Buffer.from("800100", "hex");
    const parsed = AsnParser.parse(der, ReceiptsFrom);

    expect(parsed.allOrFirstTier).toBe(AllOrFirstTier.allReceipts);
    expect(parsed.receiptList).toBeUndefined();
    expect(Buffer.from(AsnSerializer.serialize(parsed))).toEqual(der);
  });
});
