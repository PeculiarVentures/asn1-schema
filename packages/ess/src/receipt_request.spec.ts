import { AsnParser, AsnSerializer, OctetString } from "@peculiar/asn1-schema";
import { GeneralName, GeneralNames } from "@peculiar/asn1-x509";
import { describe, expect, it } from "vitest";
import { ReceiptRequest } from "./receipt_request";
import { AllOrFirstTier } from "./types";

describe("ReceiptRequest", () => {
  it("round trips with the default receiptsFrom alternative", () => {
    const request = new ReceiptRequest({
      signedContentIdentifier: new OctetString([1]),
      receiptsTo: [new GeneralNames([new GeneralName({ dNSName: "example.com" })])],
    });

    const parsed = AsnParser.parse(AsnSerializer.serialize(request), ReceiptRequest);

    expect(parsed.receiptsFrom.allOrFirstTier).toBe(AllOrFirstTier.allReceipts);
    expect(parsed.receiptsFrom.receiptList).toBeUndefined();
  });
});
