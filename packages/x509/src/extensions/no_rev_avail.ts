import { AsnProp, AsnPropTypes, AsnType, AsnTypeTypes } from "@peculiar/asn1-schema";
import { id_ce } from "../object_identifiers";

/**
 * ```asn1
 * id-ce-noRevAvail OBJECT IDENTIFIER ::= { id-ce 56 }
 * ```
 */
export const id_ce_noRevAvail = `${id_ce}.56`;

/**
 * ```asn1
 * ext-noRevAvail EXTENSION ::= {
 *   SYNTAX NULL
 *   IDENTIFIED BY id-ce-noRevAvail
 *   CRITICALITY { FALSE } }
 * ```
 */
@AsnType({ type: AsnTypeTypes.Choice })
export class NoRevAvail {
  @AsnProp({ type: AsnPropTypes.Null })
  public value: null;

  constructor(value = null) {
    this.value = value;
  }
}
