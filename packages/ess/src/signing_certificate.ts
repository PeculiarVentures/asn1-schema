import { AsnProp, AsnPropTypes, AsnIntegerArrayBufferConverter, OctetString } from "@peculiar/asn1-schema";
import { AlgorithmIdentifier, type CertificateSerialNumber, GeneralNames, PolicyInformation } from "@peculiar/asn1-x509";
import { id_sha256 } from "@peculiar/asn1-rsa";
import type { Hash } from "./types";

/**
 * ```asn1
 * IssuerSerial ::= SEQUENCE {
 *      issuer                   GeneralNames,
 *      serialNumber             CertificateSerialNumber
 * }
 * ```
 */
export class IssuerSerial {
  @AsnProp({ type: GeneralNames })
  public issuer: GeneralNames = new GeneralNames();

  @AsnProp({
    type: AsnPropTypes.Integer,
    converter: AsnIntegerArrayBufferConverter,
  })
  public serialNumber: CertificateSerialNumber = new ArrayBuffer(0);

  constructor(params: Partial<IssuerSerial> = {}) {
    Object.assign(this, params);
  }
}

/**
 * ```asn1
 * ESSCertID ::=  SEQUENCE {
 *      certHash                 Hash,
 *      issuerSerial             IssuerSerial OPTIONAL
 * }
 * ```
 */
export class ESSCertID {
  @AsnProp({ type: OctetString })
  public certHash: Hash = new OctetString();

  @AsnProp({
    type: IssuerSerial,
    optional: true,
  })
  public issuerSerial?: IssuerSerial;

  constructor(params: Partial<ESSCertID> = {}) {
    Object.assign(this, params);
  }
}

/**
 * ```asn1
 * SigningCertificate ::=  SEQUENCE {
 *     certs        SEQUENCE OF ESSCertID,
 *     policies     SEQUENCE OF PolicyInformation OPTIONAL
 * }
 * ```
 */
export class SigningCertificate {
  @AsnProp({
    type: ESSCertID,
    repeated: "sequence",
  })
  public certs: ESSCertID[] = [];

  @AsnProp({
    type: PolicyInformation,
    repeated: "sequence",
    optional: true,
  })
  public policies?: PolicyInformation[];

  constructor(params: Partial<SigningCertificate> = {}) {
    Object.assign(this, params);
  }
}

/**
 * ```asn1
 * ESSCertIDv2 ::=  SEQUENCE {
 *     hashAlgorithm           AlgorithmIdentifier
 *            DEFAULT {algorithm id-sha256},
 *     certHash                 Hash,
 *     issuerSerial             IssuerSerial OPTIONAL
 * }
 * ```
 */
export class ESSCertIDv2 {
  @AsnProp({
    type: AlgorithmIdentifier,
    defaultValue: new AlgorithmIdentifier({ algorithm: id_sha256 }),
  })
  public hashAlgorithm?: AlgorithmIdentifier;

  @AsnProp({ type: OctetString })
  public certHash: Hash = new OctetString();

  @AsnProp({
    type: IssuerSerial,
    optional: true,
  })
  public issuerSerial?: IssuerSerial;

  constructor(params: Partial<ESSCertIDv2> = {}) {
    Object.assign(this, params);
  }
}

/**
 * ```asn1
 * SigningCertificateV2 ::=  SEQUENCE {
 *     certs        SEQUENCE OF ESSCertIDv2,
 *     policies     SEQUENCE OF PolicyInformation OPTIONAL
 * }
 * ```
 */
export class SigningCertificateV2 {
  @AsnProp({
    type: ESSCertIDv2,
    repeated: "sequence",
  })
  public certs: ESSCertIDv2[] = [];

  @AsnProp({
    type: PolicyInformation,
    repeated: "sequence",
    optional: true,
  })
  public policies?: PolicyInformation[];

  constructor(params: Partial<SigningCertificateV2> = {}) {
    Object.assign(this, params);
  }
}
