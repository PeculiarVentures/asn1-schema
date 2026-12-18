import { AsnProp, AsnType, AsnTypeTypes, AsnPropTypes } from "@peculiar/asn1-schema";

/**
 * ```asn1
 * ext-ocsp-nocheck EXTENSION ::= { SYNTAX NULL IDENTIFIED
 *                                  BY id-pkix-ocsp-nocheck }
 * ```
 */
@AsnType({ type: AsnTypeTypes.Choice })
export class NoCheck {
  @AsnProp({ type: AsnPropTypes.Null })
  public value: null;

  constructor(value = null) {
    this.value = value;
  }
}
