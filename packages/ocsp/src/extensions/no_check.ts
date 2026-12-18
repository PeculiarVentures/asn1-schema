import { AsnProp, AsnType, AsnTypeTypes, AsnPropTypes } from "@peculiar/asn1-schema";

// ext-ocsp-nocheck EXTENSION ::= { SYNTAX NULL IDENTIFIED
//                                  BY id-pkix-ocsp-nocheck }

/**
 * ```asn1
 * NoCheck ::= NULL
 * ```
 *
 *@see {@link https://datatracker.ietf.org/doc/html/rfc6960#section-4.2.2.2.1 | RFC 6960, Section 4.2.2.2.1}
 */
@AsnType({ type: AsnTypeTypes.Choice })
export class NoCheck {
  @AsnProp({ type: AsnPropTypes.Null })
  public value: null;

  constructor(value = null) {
    this.value = value;
  }
}
