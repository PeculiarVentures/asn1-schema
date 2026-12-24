import { describe, expect, it } from "vitest";
import { AsnConvert } from "@peculiar/asn1-schema";
import { base64, hex } from "@peculiar/utils/encoding";
import { CertificateList } from "@peculiar/asn1-x509";
import { OtherRevocationInfoFormat, RevocationInfoChoice, RevocationInfoChoices } from "./revocation_info_choice";
import { SignedData } from "./signed_data";
import { CMSVersion } from "./types";

describe("RevocationInfoChoice", () => {
  // Empty CRL issued by `CN=ca`, created with `openssl ca -gencrl`
  const crl = base64.decode(
    "MIIBZTBPAgEBMA0GCSqGSIb3DQEBCwUAMA0xCzAJBgNVBAMMAmNhFw0yNjEyMjMwMzM1NDRaFw0yNzAxMjIwMzM1NDRaoA4wDDAKBgNVHRQEAwIBATANBgkqhkiG9w0BAQsFAAOCAQEADuZ/227WjApGbt+aF883Socth+nPLJcF71Wg8ieTRgodvy7YXKZkPP8ApauMyVIIex0/2CFN18RcWperP/2SU0VebL6f9rNMvl4dGMD0rsHBtEvLmNoO5FU+7dSHW380Cci7or2uuuaPMeZF57SfSAnVJBtGcs4x+677+49bsIkHSr7JByRyUE51safRyXg20WqylFRa3Q1CgczGgTvFrs0i+AesV4jvfcPo9hl/24EkSjVysOfX2oOPaKrESegcwO6FiaJzDz4NHPO41VOpm+2DBpmV4sxxLcoTSQnjIieJUcYO1zeqGaA4oV5E6y6MPyhekQO+pQ7GyqJtyyu1Hw==",
  );
  // [1] { OBJECT IDENTIFIER 1.3.6.1.5.5.7.16.2, NULL }
  const other = "a10c06082b060105050710020500";

  it("round-trips a CRL", () => {
    const choice = AsnConvert.parse(crl, RevocationInfoChoice);

    expect(choice.other).toBeUndefined();
    expect(choice.crl).toBeInstanceOf(CertificateList);
    expect(choice.crl?.tbsCertList.issuer[0][0].value.toString()).toBe("ca");
    expect(hex.encode(AsnConvert.serialize(choice))).toBe(hex.encode(crl));
  });

  it("round-trips other revocation info", () => {
    const choice = AsnConvert.parse(hex.decode(other), RevocationInfoChoice);

    expect(choice.crl).toBeUndefined();
    expect(choice.other).toBeInstanceOf(OtherRevocationInfoFormat);
    expect(choice.other?.otherRevInfoFormat).toBe("1.3.6.1.5.5.7.16.2");
    expect(hex.encode(AsnConvert.serialize(choice))).toBe(other);
  });

  it("round-trips SignedData with CRLs", () => {
    const signedData = new SignedData({
      version: CMSVersion.v1,
      crls: new RevocationInfoChoices([new RevocationInfoChoice({ crl: AsnConvert.parse(crl, CertificateList) })]),
    });
    signedData.encapContentInfo.eContentType = "1.2.840.113549.1.7.1";

    const raw = AsnConvert.serialize(signedData);
    const parsed = AsnConvert.parse(raw, SignedData);

    expect(parsed.version).toBe(CMSVersion.v1);
    expect(parsed.crls?.length).toBe(1);
    expect(hex.encode(AsnConvert.serialize(parsed.crls![0]))).toBe(hex.encode(crl));
    expect(hex.encode(AsnConvert.serialize(parsed))).toBe(hex.encode(raw));
  });
});
