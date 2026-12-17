/**
 * ```asn1
 * id-pkix  OBJECT IDENTIFIER  ::=
 *               { iso(1) identified-organization(3) dod(6) internet(1)
 *                       security(5) mechanisms(5) pkix(7) }
 * ```
 */
export const id_pkix = "1.3.6.1.5.5.7";

// -- PKIX arcs

/**
 * ```asn1
 * id-pe OBJECT IDENTIFIER ::= { id-pkix 1 }
 *         -- arc for private certificate extensions
 * ```
 */
export const id_pe = `${id_pkix}.1`;

/**
 * ```asn1
 * id-qt OBJECT IDENTIFIER ::= { id-pkix 2 }
 *         -- arc for policy qualifier types
 * ```
 */
export const id_qt = `${id_pkix}.2`;

/**
 * ```asn1
 * id-kp OBJECT IDENTIFIER ::= { id-pkix 3 }
 *         -- arc for extended key purpose OIDS
 * ```
 */
export const id_kp = `${id_pkix}.3`;

/**
 * ```asn1
 * id-ad OBJECT IDENTIFIER ::= { id-pkix 48 }
 *         -- arc for access descriptors
 * ```
 */
export const id_ad = `${id_pkix}.48`;

/**
 * ```asn1
 * id-on OBJECT IDENTIFIER ::= { id-pkix 8 }
 *         -- arc for other name forms
 * ```
 */
export const id_on = `${id_pkix}.8`;

// -- policyQualifierIds for Internet policy qualifiers

/**
 * ```asn1
 * id-qt-cps      OBJECT IDENTIFIER ::=  { id-qt 1 }
 *       -- OID for CPS qualifier
 * ```
 */
export const id_qt_csp = `${id_qt}.1`;

/**
 * ```asn1
 * id-qt-unotice  OBJECT IDENTIFIER ::=  { id-qt 2 }
 *       -- OID for user notice qualifier
 * ```
 */
export const id_qt_unotice = `${id_qt}.2`;

// -- access descriptor definitions

/**
 * ```asn1
 * id-ad-ocsp         OBJECT IDENTIFIER ::= { id-ad 1 }
 * ```
 */
export const id_ad_ocsp = `${id_ad}.1`;

/**
 * ```asn1
 * id-ad-caIssuers    OBJECT IDENTIFIER ::= { id-ad 2 }
 * ```
 */
export const id_ad_caIssuers = `${id_ad}.2`;

/**
 * ```asn1
 * id-ad-timeStamping OBJECT IDENTIFIER ::= { id-ad 3 }
 * ```
 */
export const id_ad_timeStamping = `${id_ad}.3`;

/**
 * ```asn1
 * id-ad-caRepository OBJECT IDENTIFIER ::= { id-ad 5 }
 * ```
 */
export const id_ad_caRepository = `${id_ad}.5`;

/**
 * ```asn1
 * id-ce OBJECT IDENTIFIER  ::=  {joint-iso-ccitt(2) ds(5) 29}
 * ```
 */
export const id_ce = "2.5.29";

/**
 * ```asn1
 * id-alg-unsigned OBJECT IDENTIFIER ::= { iso(1) identified-organization(3)
 *     dod(6) internet(1) security(5) mechanisms(5) pkix(7) alg(6) 36 }
 * ```
 *
 * Placeholder signature algorithm for unsigned certificates. The parameters
 * MUST be absent and `signatureValue` MUST be a zero-length BIT STRING. An
 * unsigned certificate is never self-signed, even when its issuer equals its
 * subject, and MUST be rejected in a certification path.
 *
 * @see {@link https://www.rfc-editor.org/rfc/rfc9925.html | RFC 9925}
 */
export const id_alg_unsigned = "1.3.6.1.5.5.7.6.36";

/**
 * ```asn1
 * id-on-SmtpUTF8Mailbox OBJECT IDENTIFIER ::= { id-on 9 }
 * ```
 */
export const id_on_SmtpUTF8Mailbox = `${id_on}.9`;
