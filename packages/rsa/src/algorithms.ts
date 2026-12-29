import { AsnConvert, AsnOctetStringConverter } from "@peculiar/asn1-schema";
import { AlgorithmIdentifier } from "@peculiar/asn1-x509";
import * as oid from "./object_identifiers";

function create(algorithm: string): AlgorithmIdentifier {
  return new AlgorithmIdentifier({
    algorithm,
    parameters: null,
  });
}

export const md2 = create(oid.id_md2);
export const md4 = create(oid.id_md5);
export const sha1 = create(oid.id_sha1);
export const sha224 = create(oid.id_sha224);
export const sha256 = create(oid.id_sha256);
export const sha384 = create(oid.id_sha384);
export const sha512 = create(oid.id_sha512);
export const sha512_224 = create(oid.id_sha512_224);
export const sha512_256 = create(oid.id_sha512_256);

export const mgf1SHA1 = new AlgorithmIdentifier({
  algorithm: oid.id_mgf1,
  parameters: AsnConvert.serialize(sha1),
});

export const pSpecifiedEmpty = new AlgorithmIdentifier({
  algorithm: oid.id_pSpecified,
  parameters: AsnConvert.serialize(AsnOctetStringConverter.toASN(new ArrayBuffer(0))),
});

// PKCS1Algorithms    ALGORITHM-IDENTIFIER ::= {
//   { OID rsaEncryption                PARAMETERS NULL } |
//   { OID md2WithRSAEncryption         PARAMETERS NULL } |
//   { OID md5WithRSAEncryption         PARAMETERS NULL } |
//   { OID sha1WithRSAEncryption        PARAMETERS NULL } |
//   { OID sha224WithRSAEncryption      PARAMETERS NULL } |
//   { OID sha256WithRSAEncryption      PARAMETERS NULL } |
//   { OID sha384WithRSAEncryption      PARAMETERS NULL } |
//   { OID sha512WithRSAEncryption      PARAMETERS NULL } |
//   { OID sha512-224WithRSAEncryption  PARAMETERS NULL } |
//   { OID sha512-256WithRSAEncryption  PARAMETERS NULL } |
//   { OID id-RSAES-OAEP   PARAMETERS RSAES-OAEP-params } |
//   PKCS1PSourceAlgorithms                               |
//   { OID id-RSASSA-PSS   PARAMETERS RSASSA-PSS-params },
//   ...  -- Allows for future expansion --
// }

export const rsaEncryption = create(oid.id_rsaEncryption);
export const md2WithRSAEncryption = create(oid.id_md2WithRSAEncryption);
export const md5WithRSAEncryption = create(oid.id_md5WithRSAEncryption);
export const sha1WithRSAEncryption = create(oid.id_sha1WithRSAEncryption);
export const sha224WithRSAEncryption = create(oid.id_sha224WithRSAEncryption);
export const sha256WithRSAEncryption = create(oid.id_sha256WithRSAEncryption);
export const sha384WithRSAEncryption = create(oid.id_sha384WithRSAEncryption);
export const sha512WithRSAEncryption = create(oid.id_sha512WithRSAEncryption);
export const sha512_224WithRSAEncryption = create(oid.id_sha512_224WithRSAEncryption);
export const sha512_256WithRSAEncryption = create(oid.id_sha512_256WithRSAEncryption);
